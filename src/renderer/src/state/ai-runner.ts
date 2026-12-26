import { nanoid } from 'nanoid'
import type { AIRunner } from '@shared/ai/runner'
import { getBridge } from '../platform'
import { useSettings } from './settings-store'
import { useRunTimings } from './run-timings'
import { usePlanLimits } from './plan-limits'

/**
 * Builds the engine's AIRunner on top of the bridge: picks the provider and
 * model from settings, limits concurrency, wires streaming and cancellation.
 */
export class GenerationTimeoutError extends Error {
  constructor(seconds: number) {
    super(
      `The AI took longer than ${seconds} seconds, so I stopped it. You can raise the limit in Settings → Generation.`,
    )
    this.name = 'GenerationTimeoutError'
  }
}

let active = 0
const queue: (() => void)[] = []

async function acquire(): Promise<void> {
  const max = Math.max(1, useSettings.getState().settings.maxConcurrency)
  if (active < max) {
    active++
    return
  }
  await new Promise<void>((r) => queue.push(r))
  active++
}

function release(): void {
  active--
  queue.shift()?.()
}

export const runAI: AIRunner = async (input, options) => {
  const queuedAt = performance.now()
  await acquire()
  const startedAt = performance.now()
  let firstTextAt: number | null = null
  let ok = false
  const bridge = getBridge()
  const { settings } = useSettings.getState()
  const provider = settings.provider
  const model =
    provider === 'anthropic'
      ? settings.providers.anthropic.model
      : provider === 'claude-code' || provider === 'codex'
        ? settings.providers[provider].model
        : undefined
  const runId = nanoid()
  // Settings → Generation → timeout (0 = never). Cancels the run and reports why.
  const timeoutSec = settings.generationTimeoutSec ?? 0
  let timedOut = false
  const timer =
    timeoutSec > 0
      ? setTimeout(() => {
          timedOut = true
          void bridge.ai.cancel(runId)
        }, timeoutSec * 1000)
      : undefined
  let text = ''
  const off = bridge.ai.onEvent((e) => {
    if (e.runId !== runId) return
    if (e.type === 'done' && e.limits?.length) usePlanLimits.getState().set(provider, e.limits)
    if (e.type === 'delta') {
      if (firstTextAt === null) firstTextAt = performance.now()
      text += e.text
      options?.onDelta?.(text)
    }
  })
  const onAbort = () => void bridge.ai.cancel(runId)
  options?.signal?.addEventListener('abort', onAbort, { once: true })
  try {
    if (options?.signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    // Faster drafts: low reasoning effort unless the engine asked for a specific one.
    const effort = input.effort ?? (settings.generationSpeed === 'fast' ? 'low' : undefined)
    const res = await bridge.ai.run({
      runId,
      provider,
      model,
      ...input,
      ...(effort ? { effort } : {}),
    })
    if (timedOut) throw new GenerationTimeoutError(timeoutSec)
    ok = true
    text = res.text
    return res.text
  } catch (e) {
    if (timedOut) throw new GenerationTimeoutError(timeoutSec)
    throw e
  } finally {
    const end = performance.now()
    useRunTimings.getState().add({
      at: Date.now(),
      purpose: input.purpose,
      provider,
      queuedMs: Math.round(startedAt - queuedAt),
      firstTextMs: firstTextAt === null ? null : Math.round(firstTextAt - startedAt),
      totalMs: Math.round(end - startedAt),
      promptChars: (input.system?.length ?? 0) + (input.prompt?.length ?? 0),
      outputChars: text.length,
      ok,
    })
    clearTimeout(timer)
    off()
    options?.signal?.removeEventListener('abort', onAbort)
    release()
  }
}
