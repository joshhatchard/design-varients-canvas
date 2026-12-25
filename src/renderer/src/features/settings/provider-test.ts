import { nanoid } from 'nanoid'
import type { DvBridge } from '@shared/bridge'
import type { AppSettings, ProviderId, ProviderStatus } from '@shared/types'

export interface ProviderTestResult {
  ok: boolean
  status: ProviderStatus
  /** Round trip for the test prompt, in ms (0 if it never ran). */
  ms: number
  /** First line of the model's answer. */
  reply?: string
  error?: string
}

export const TEST_PROMPT = 'Reply with the single word OK.'
export const TEST_TIMEOUT_MS = 90_000

/** The model configured for a provider, if any. */
export function modelFor(settings: AppSettings, id: ProviderId): string | undefined {
  if (id === 'anthropic') return settings.providers.anthropic.model || undefined
  if (id === 'claude-code' || id === 'codex') return settings.providers[id].model || undefined
  return undefined
}

/**
 * Checks that an engine works end to end: is it installed / configured, and
 * does a tiny prompt come back? Uses the same bridge path as real generations,
 * so a pass here means generations will reach the engine too.
 */
export async function testProvider(
  bridge: DvBridge,
  id: ProviderId,
  settings: AppSettings,
  options: { timeoutMs?: number; now?: () => number } = {},
): Promise<ProviderTestResult> {
  const now = options.now ?? (() => performance.now())
  const timeoutMs = options.timeoutMs ?? TEST_TIMEOUT_MS
  // Bridges that implement the engine's own test (install, sign-in, one-word
  // reply, plain error messages) get it; others fall back to detect + run.
  if (bridge.ai.test) return viaBridgeTest(bridge, id, now)
  let status: ProviderStatus
  try {
    status = await bridge.ai.detectOne(id)
  } catch (e) {
    status = { id, label: id, available: false, detail: errorMessage(e) }
  }
  if (!status.available) {
    return { ok: false, status, ms: 0, error: status.detail ?? `${status.label} isn't available.` }
  }

  const runId = `test-${nanoid(8)}`
  const started = now()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      bridge.ai.run({
        runId,
        provider: id,
        model: modelFor(settings, id),
        system: 'You are a connectivity check. Answer as briefly as possible.',
        prompt: TEST_PROMPT,
        maxTokens: 16,
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          void bridge.ai.cancel(runId)
          reject(new Error(`No answer after ${Math.round(timeoutMs / 1000)} seconds.`))
        }, timeoutMs)
      }),
    ])
    const ms = Math.max(0, Math.round(now() - started))
    const reply = firstLine(result.text)
    if (!reply) return { ok: false, status, ms, error: 'The engine answered with nothing.' }
    return { ok: true, status, ms, reply }
  } catch (e) {
    return { ok: false, status, ms: Math.round(now() - started), error: errorMessage(e) }
  } finally {
    clearTimeout(timer)
  }
}

async function viaBridgeTest(
  bridge: DvBridge,
  id: ProviderId,
  now: () => number,
): Promise<ProviderTestResult> {
  const started = now()
  try {
    const [r, status] = await Promise.all([
      bridge.ai.test!(id),
      bridge.ai
        .detectOne(id)
        .catch((e): ProviderStatus => ({
          id,
          label: id,
          available: false,
          detail: errorMessage(e),
        })),
    ])
    const ms = r.latencyMs ?? Math.round(now() - started)
    const merged: ProviderStatus = {
      ...status,
      available: status.available || r.ok,
      version: status.version ?? r.version,
    }
    return r.ok
      ? { ok: true, status: merged, ms, reply: r.message }
      : { ok: false, status: merged, ms, error: r.message }
  } catch (e) {
    return {
      ok: false,
      status: { id, label: id, available: false },
      ms: Math.round(now() - started),
      error: errorMessage(e),
    }
  }
}

function firstLine(text: string): string {
  const line = text.trim().split('\n')[0]?.trim() ?? ''
  return line.length > 80 ? `${line.slice(0, 79)}…` : line
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  return String(e)
}

/** "1.2 s" / "640 ms" */
export function formatDuration(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`
}
