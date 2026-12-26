import type { AIUsage, PlanLimit } from '@shared/types/ai'

/**
 * Pure parsers for the CLIs' JSONL output, kept apart from process handling
 * so they can be tested against recorded fixtures.
 *
 * Feed each stdout line to `line()`; it returns the new text (if any) to
 * stream to the UI. `finish()` returns the final answer or an error.
 */

export interface StreamOutcome {
  text: string
  usage?: AIUsage
  /** Set when the CLI reported a failure (auth, rate limit, API error...). */
  error?: string
  /** Plan limits the CLI reported during the run, if it reported any. */
  limits?: PlanLimit[]
}

export interface CliStreamParser {
  line(line: string): string
  finish(exitCode: number | null, stderr: string): StreamOutcome
}

type Json = Record<string, unknown>

const WINDOW_NAMES: Record<string, string> = {
  five_hour: 'Session (5h)',
  seven_day: 'Weekly',
  seven_day_opus: 'Weekly (Opus)',
  seven_day_sonnet: 'Weekly (Sonnet)',
}

/** A percentage from 0 to 100; `fraction` values (Claude's utilization) run 0 to 1. */
const pct = (v: unknown, fraction = false): number | undefined => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : undefined
  if (n === undefined) return undefined
  return Math.max(0, Math.min(100, fraction && n <= 1 ? n * 100 : n))
}

const isoFromSeconds = (v: unknown): string | undefined =>
  typeof v === 'number' && v > 1e9 ? new Date(v * 1000).toISOString() : undefined

/** Claude Code: `{"type":"rate_limit_event","rate_limit_info":{...}}` (newer CLIs). */
export function claudeLimit(msg: Json): PlanLimit | null {
  if (msg.type !== 'rate_limit_event') return null
  const info = msg.rate_limit_info as Json | undefined
  if (!info || typeof info !== 'object') return null
  const kind = typeof info.rateLimitType === 'string' ? info.rateLimitType : ''
  const limit: PlanLimit = { label: WINDOW_NAMES[kind] ?? (kind.replace(/_/g, ' ') || 'Plan') }
  const used = pct(info.utilization, true)
  if (used !== undefined) limit.usedPercent = Math.round(used)
  const resets = isoFromSeconds(info.resetsAt)
  if (resets) limit.resetsAt = resets
  if (typeof info.status === 'string') limit.status = info.status
  return limit
}

/** Codex: a `rate_limits` object with `primary` / `secondary` windows, wherever the event nests it. */
export function codexLimits(ev: Json, now = Date.now()): PlanLimit[] {
  const nest = (o: unknown, k: string) =>
    o && typeof o === 'object' ? ((o as Json)[k] as Json | undefined) : undefined
  const rl =
    nest(ev, 'rate_limits') ??
    nest(nest(ev, 'msg'), 'rate_limits') ??
    nest(nest(ev, 'payload'), 'rate_limits') ??
    nest(nest(ev, 'info'), 'rate_limits')
  if (!rl) return []
  const out: PlanLimit[] = []
  for (const key of ['primary', 'secondary'] as const) {
    const w = rl[key] as Json | undefined
    if (!w || typeof w !== 'object') continue
    const minutes = typeof w.window_minutes === 'number' ? w.window_minutes : undefined
    const label =
      minutes === undefined
        ? key === 'primary'
          ? 'Session'
          : 'Weekly'
        : minutes >= 60 * 24 * 6
          ? 'Weekly'
          : `Session (${Math.round(minutes / 60)}h)`
    const limit: PlanLimit = { label }
    const used = pct(w.used_percent)
    if (used !== undefined) limit.usedPercent = Math.round(used)
    const resets =
      isoFromSeconds(w.resets_at) ??
      (typeof w.resets_in_seconds === 'number'
        ? new Date(now + w.resets_in_seconds * 1000).toISOString()
        : undefined)
    if (resets) limit.resetsAt = resets
    out.push(limit)
  }
  return out
}

function parseLine(line: string): Json | null {
  const t = line.trim()
  if (!t.startsWith('{')) return null
  try {
    const v = JSON.parse(t) as unknown
    return v && typeof v === 'object' ? (v as Json) : null
  } catch {
    return null
  }
}

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined)

function lastLines(s: string, n = 6): string {
  return s.trim().split('\n').slice(-n).join('\n').trim()
}

/**
 * `claude -p --output-format stream-json --verbose --include-partial-messages`
 *
 * - `stream_event` wraps raw API events; text arrives as content_block_delta /
 *   text_delta. Only top-level events count (`parent_tool_use_id` null).
 * - `assistant` carries each complete message. Used when no partial deltas
 *   arrived for it (older CLIs, or partial messages off).
 * - `result` ends the run. `is_error: true` means failure even when
 *   `subtype` is "success" (e.g. not signed in); the text is in `result`.
 * - `system/api_retry` reports retries; we keep the last one for errors.
 */
export function createClaudeStreamParser(): CliStreamParser {
  let text = ''
  let deltaInMessage = false
  let result: Json | null = null
  let lastRetry: string | undefined
  const limits = new Map<string, PlanLimit>()

  return withLimits(limits, {
    line(raw) {
      const msg = parseLine(raw)
      if (!msg) return ''
      const limit = claudeLimit(msg)
      if (limit) {
        limits.set(limit.label, limit)
        return ''
      }
      const topLevel = msg.parent_tool_use_id == null
      switch (msg.type) {
        case 'stream_event': {
          if (!topLevel) return ''
          const ev = msg.event as Json | undefined
          if (ev?.type === 'message_start') deltaInMessage = false
          const delta = ev?.delta as Json | undefined
          if (ev?.type === 'content_block_delta' && delta?.type === 'text_delta') {
            const t = str(delta.text) ?? ''
            if (t) {
              deltaInMessage = true
              text += t
              return t
            }
          }
          return ''
        }
        case 'assistant': {
          if (!topLevel) return ''
          const m = msg.message as Json | undefined
          const hadDeltas = deltaInMessage
          deltaInMessage = false
          // Synthetic messages are the CLI's own notices (errors), not model output.
          if (hadDeltas || m?.model === '<synthetic>') return ''
          const blocks = Array.isArray(m?.content) ? (m!.content as Json[]) : []
          const t = blocks
            .filter((b) => b?.type === 'text')
            .map((b) => str(b.text) ?? '')
            .join('')
          text += t
          return t
        }
        case 'system':
          if (msg.subtype === 'api_retry') {
            const status = num(msg.error_status)
            lastRetry = `${str(msg.error) ?? 'API error'}${status ? ` (HTTP ${status})` : ''}`
          }
          return ''
        case 'result':
          result = msg
          return ''
        default:
          return ''
      }
    },
    finish(exitCode, stderr) {
      if (result) {
        const usage: AIUsage = {
          costUsd: num(result.total_cost_usd),
          inputTokens: num((result.usage as Json | undefined)?.input_tokens),
          outputTokens: num((result.usage as Json | undefined)?.output_tokens),
        }
        const resText = str(result.result)
        const subtype = str(result.subtype) ?? ''
        if (result.is_error === true || subtype.startsWith('error')) {
          const errors = Array.isArray(result.errors) ? result.errors.map(String).join('; ') : ''
          return {
            text,
            usage,
            error: resText || errors || lastRetry || `Claude Code failed (${subtype || 'error'})`,
          }
        }
        return { text: resText || text, usage }
      }
      if (exitCode === 0 && text) return { text }
      return {
        text,
        error:
          lastLines(stderr) ||
          lastRetry ||
          (exitCode === null
            ? 'Claude Code could not be started'
            : `claude exited with code ${exitCode}`),
      }
    },
  })
}

/** Adds the plan limits seen during the run to the parser's outcome. */
function withLimits(limits: Map<string, PlanLimit>, parser: CliStreamParser): CliStreamParser {
  return {
    line: (l) => parser.line(l),
    finish(exitCode, stderr) {
      const out = parser.finish(exitCode, stderr)
      return limits.size ? { ...out, limits: [...limits.values()] } : out
    },
  }
}

/**
 * `codex exec --json`
 *
 * Events: thread.started, turn.started, item.started / item.updated /
 * item.completed (items carry `type`, e.g. "agent_message" with `text`),
 * turn.completed (with `usage`), turn.failed, error.
 *
 * Some Codex versions stream an agent message as growing snapshots in
 * item.updated, others send fragments (`delta.text`); a few only send the
 * completed item. We handle all three: snapshots are diffed against what was
 * already streamed, fragments are appended, and the completed item is the
 * source of truth for the final answer.
 */
export function createCodexStreamParser(): CliStreamParser {
  const seen = new Map<string, string>()
  let lastMessage = ''
  let streamed = ''
  let usage: AIUsage | undefined
  let failure: string | undefined
  const limits = new Map<string, PlanLimit>()

  function snapshot(id: string, full: string): string {
    const prev = seen.get(id) ?? ''
    seen.set(id, full)
    if (full.startsWith(prev)) {
      const d = full.slice(prev.length)
      streamed += d
      return d
    }
    return '' // rewritten mid-stream; the final text wins at the end
  }

  return withLimits(limits, {
    line(raw) {
      const ev = parseLine(raw)
      if (!ev) return ''
      for (const l of codexLimits(ev)) limits.set(l.label, l)
      const type = str(ev.type) ?? ''
      if (type.startsWith('item.')) {
        const nested = ev.item as Json | undefined
        const item = nested ?? ev
        const itemType = nested ? (str(nested.type) ?? str(nested.item_type)) : str(ev.item_type)
        if (itemType !== 'agent_message') return ''
        const id = str(item.id) ?? str(item.item_id) ?? 'msg'
        const delta = (item.delta ?? ev.delta) as Json | string | undefined
        if (delta !== undefined && str(item.text) === undefined) {
          const t =
            typeof delta === 'string' ? delta : (str(delta.text_delta) ?? str(delta.text) ?? '')
          if (!t) return ''
          seen.set(id, (seen.get(id) ?? '') + t)
          streamed += t
          return t
        }
        const full = str(item.text)
        if (full === undefined) return ''
        const d = snapshot(id, full)
        if (type === 'item.completed') lastMessage = full
        return d
      }
      if (type === 'turn.completed') {
        const u = ev.usage as Json | undefined
        if (u)
          usage = {
            inputTokens: num(u.input_tokens),
            outputTokens: num(u.output_tokens),
          }
      } else if (type === 'turn.failed') {
        failure = str((ev.error as Json | undefined)?.message) ?? 'Codex turn failed'
      } else if (type === 'error') {
        failure = str(ev.message) ?? str((ev.error as Json | undefined)?.message) ?? 'Codex error'
      }
      return ''
    },
    finish(exitCode, stderr) {
      const text = lastMessage || [...seen.values()].pop() || streamed
      if (failure && !lastMessage) return { text, usage, error: failure }
      if (exitCode !== 0 && !text)
        return {
          text,
          usage,
          error:
            lastLines(stderr) ||
            (exitCode === null
              ? 'Codex could not be started'
              : `codex exited with code ${exitCode}`),
        }
      return { text, usage }
    },
  })
}
