import type { AIPurpose, AIRunRequest, AIRunResult, ProviderId } from '../types/ai'
import { classifyAIError } from './errors'

/**
 * Per-generation usage: which engine ran, what for, how long it took and,
 * where the engine reports them, tokens and cost. Kept on this computer only
 * (no telemetry). Claude Code and Codex runs on a subscription have no
 * per-call price, so for those time and tokens are what's shown.
 */

export interface UsageRecord {
  /** ISO time the run started. */
  at: string
  runId: string
  purpose: AIPurpose
  /** Engine that produced the result (after any fallback). */
  provider: ProviderId
  /** Engine that was asked first, when a fallback happened. */
  requestedProvider?: ProviderId
  model?: string
  ok: boolean
  /** Failure kind when not ok (usage-limit, signed-out...). */
  errorKind?: string
  durationMs: number
  inputTokens?: number
  outputTokens?: number
  costUsd?: number
}

export interface UsageTotals {
  runs: number
  failed: number
  durationMs: number
  inputTokens: number
  outputTokens: number
  costUsd: number
}

export interface UsageSummary {
  /** Newest first, at most `limit` records. */
  recent: UsageRecord[]
  total: UsageTotals
  last24h: UsageTotals
  last7d: UsageTotals
  byProvider: Partial<Record<ProviderId, UsageTotals>>
  byPurpose: Partial<Record<AIPurpose, UsageTotals>>
  /** Since when records are kept. */
  since?: string
}

const emptyTotals = (): UsageTotals => ({
  runs: 0,
  failed: 0,
  durationMs: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
})

function add(t: UsageTotals, r: UsageRecord): void {
  t.runs++
  if (!r.ok) t.failed++
  t.durationMs += r.durationMs
  t.inputTokens += r.inputTokens ?? 0
  t.outputTokens += r.outputTokens ?? 0
  t.costUsd += r.costUsd ?? 0
}

export function summarizeUsage(records: UsageRecord[], now = Date.now(), limit = 50): UsageSummary {
  const total = emptyTotals()
  const last24h = emptyTotals()
  const last7d = emptyTotals()
  const byProvider: UsageSummary['byProvider'] = {}
  const byPurpose: UsageSummary['byPurpose'] = {}
  for (const r of records) {
    const age = now - Date.parse(r.at)
    add(total, r)
    if (age <= 86_400_000) add(last24h, r)
    if (age <= 7 * 86_400_000) add(last7d, r)
    add((byProvider[r.provider] ??= emptyTotals()), r)
    add((byPurpose[r.purpose] ??= emptyTotals()), r)
  }
  const sorted = [...records].sort((a, b) => b.at.localeCompare(a.at))
  return {
    recent: sorted.slice(0, limit),
    total,
    last24h,
    last7d,
    byProvider,
    byPurpose,
    since: sorted.at(-1)?.at,
  }
}

/** Build a record from a finished (or failed) run. */
export function usageRecord(
  req: AIRunRequest,
  startedAt: number,
  outcome: { result: AIRunResult } | { error: unknown },
  endedAt = Date.now(),
): UsageRecord {
  const base = {
    at: new Date(startedAt).toISOString(),
    runId: req.runId,
    purpose: req.purpose ?? 'other',
    durationMs: Math.max(0, endedAt - startedAt),
  }
  if ('result' in outcome) {
    const { result } = outcome
    const provider = result.provider ?? req.provider
    const fellBack = provider !== req.provider
    return {
      ...base,
      provider,
      // After a fallback the other engine used its own model, which we don't know here.
      ...(fellBack ? { requestedProvider: req.provider } : req.model ? { model: req.model } : {}),
      ok: true,
      inputTokens: result.usage?.inputTokens,
      outputTokens: result.usage?.outputTokens,
      costUsd: result.usage?.costUsd,
    }
  }
  return {
    ...base,
    provider: req.provider,
    ...(req.model ? { model: req.model } : {}),
    ok: false,
    errorKind: classifyAIError(outcome.error),
  }
}

/**
 * In-memory log with a size cap and an optional persist hook (the desktop
 * app writes a JSON file, the web build IndexedDB). Cancelled runs and
 * connection tests are not recorded.
 */
export class UsageLog {
  private records: UsageRecord[]

  constructor(
    initial: UsageRecord[] = [],
    private opts: { max?: number; persist?: (records: UsageRecord[]) => void } = {},
  ) {
    this.records = initial.slice(-(opts.max ?? 2000))
  }

  add(record: UsageRecord): void {
    if (record.purpose === 'test' || record.errorKind === 'cancelled') return
    this.records.push(record)
    const max = this.opts.max ?? 2000
    if (this.records.length > max) this.records.splice(0, this.records.length - max)
    this.opts.persist?.(this.records)
  }

  all(): UsageRecord[] {
    return [...this.records]
  }

  summary(now = Date.now()): UsageSummary {
    return summarizeUsage(this.records, now)
  }

  clear(): void {
    this.records = []
    this.opts.persist?.(this.records)
  }
}

/** Run something and log it, whatever the outcome. */
export async function trackRun(
  log: UsageLog,
  req: AIRunRequest,
  run: () => Promise<AIRunResult>,
): Promise<AIRunResult> {
  const started = Date.now()
  try {
    const result = await run()
    log.add(usageRecord(req, started, { result }))
    return result
  } catch (error) {
    log.add(usageRecord(req, started, { error }))
    throw error
  }
}
