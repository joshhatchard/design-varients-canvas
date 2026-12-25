import type {
  AIProvider,
  AIRunRequest,
  AIRunResult,
  AIStreamEvent,
  ProviderId,
  ProviderTestResult,
} from '../types/ai'
import { classifyAIError, describeAIError, friendlyAIError } from './errors'

/**
 * Engine fallback and connection tests, shared by the desktop registry and
 * the web bridge.
 *
 * Fallback rule: if a provider fails *before writing any text* (not
 * installed, signed out, usage limit, rate limit, outage...), the same
 * request runs on the next provider in the chain, under the same runId. A
 * failure after text has streamed is reported as is, because the renderer has
 * already shown that text. Cancelling never falls back.
 */

export interface FallbackStep {
  provider: AIProvider
  /** Model for this provider (each engine has its own model setting). */
  model?: string
}

export async function runWithFallback(args: {
  req: AIRunRequest
  chain: FallbackStep[]
  emit: (e: AIStreamEvent) => void
  signal: AbortSignal
}): Promise<AIRunResult> {
  const { req, chain, emit, signal } = args
  if (!chain.length) throw new Error(`No AI engine available for ${req.provider}`)
  let firstFailure: { provider: ProviderId; reason: string } | undefined

  for (let i = 0; i < chain.length; i++) {
    const step = chain[i]!
    const isLast = i === chain.length - 1
    let wrote = false
    let lastError: string | undefined
    // Hold back this provider's own 'error' event until we know whether we
    // will fall back; pass everything else straight through.
    const relay = (e: AIStreamEvent) => {
      if (e.type === 'delta') wrote = true
      if (e.type === 'error') {
        lastError = e.message
        return
      }
      if (e.type === 'start' && i > 0) return
      emit(e)
    }
    try {
      const res = await step.provider.run(
        { ...req, provider: step.provider.id, model: step.model },
        relay,
        signal,
      )
      return {
        ...res,
        provider: step.provider.id,
        ...(firstFailure ? { fallbackFrom: firstFailure } : {}),
      }
    } catch (e) {
      const kind = classifyAIError(e)
      const message = describeAIError(lastError ?? e, step.provider.id)
      if (kind === 'cancelled' || signal.aborted) throw e
      if (wrote || isLast) {
        emit({ runId: req.runId, type: 'error', message })
        throw new Error(message, { cause: e })
      }
      const next = chain[i + 1]!.provider.id
      firstFailure ??= { provider: step.provider.id, reason: message }
      emit({
        runId: req.runId,
        type: 'fallback',
        from: step.provider.id,
        to: next,
        reason: message,
      })
    }
  }
  /* c8 ignore next */
  throw new Error('unreachable')
}

/** The chain for a request: the main provider, then each fallback not already listed. */
export function fallbackChain(
  main: ProviderId,
  fallbacks: (ProviderId | undefined)[],
): ProviderId[] {
  const out: ProviderId[] = [main]
  for (const f of fallbacks) if (f && !out.includes(f)) out.push(f)
  return out
}

const TEST_SYSTEM = 'You are a connection check. Follow the instruction exactly.'
const TEST_PROMPT = 'Reply with the single word OK and nothing else.'

/**
 * Short "test connection" for the settings screen. Checks install and sign-in
 * first (free), then makes one tiny run and times it.
 */
export async function testProvider(
  provider: AIProvider,
  opts: { model?: string; timeoutMs?: number } = {},
): Promise<ProviderTestResult> {
  const id = provider.id
  const status = await provider.detect()
  if (!status.available) {
    const kind =
      status.installed === false
        ? 'not-installed'
        : status.signedIn === false
          ? 'signed-out'
          : 'other'
    return {
      id,
      ok: false,
      errorKind: kind,
      version: status.version,
      message: status.detail ?? friendlyAIError(kind, id) ?? `${status.label} is not available.`,
    }
  }
  const ac = new AbortController()
  const timer = setTimeout(
    () => ac.abort(new DOMException('Timed out', 'TimeoutError')),
    opts.timeoutMs ?? 90_000,
  )
  const started = Date.now()
  let lastError: string | undefined
  try {
    const res = await provider.run(
      {
        runId: `test-${id}-${started}`,
        provider: id,
        system: TEST_SYSTEM,
        purpose: 'test',
        prompt: TEST_PROMPT,
        model: opts.model,
        effort: 'low',
        maxTokens: 1000,
      },
      (e) => {
        if (e.type === 'error') lastError = e.message
      },
      ac.signal,
    )
    const latencyMs = Date.now() - started
    if (!res.text.trim())
      return {
        id,
        ok: false,
        errorKind: 'other',
        latencyMs,
        version: status.version,
        message: `${status.label} answered with nothing. Try again.`,
      }
    return {
      id,
      ok: true,
      latencyMs,
      version: status.version,
      message: `${status.label} is working (answered in ${(latencyMs / 1000).toFixed(1)}s).`,
    }
  } catch (e) {
    const timedOut = ac.signal.aborted
    const err = timedOut ? new Error('Timed out') : (lastError ?? e)
    return {
      id,
      ok: false,
      errorKind: timedOut ? 'timeout' : classifyAIError(err),
      latencyMs: Date.now() - started,
      version: status.version,
      message: describeAIError(err, id),
    }
  } finally {
    clearTimeout(timer)
  }
}
