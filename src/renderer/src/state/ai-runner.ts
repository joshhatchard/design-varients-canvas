import { nanoid } from 'nanoid'
import { maskDataUrls } from '@shared/ai/data-urls'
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

const cancelled = () => new DOMException('Cancelled', 'AbortError')

/** Wait for a free slot. Aborting while queued leaves the queue and rejects. */
async function acquire(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw cancelled()
  const max = Math.max(1, useSettings.getState().settings.maxConcurrency)
  if (active < max) {
    active++
    return
  }
  await new Promise<void>((resolve, reject) => {
    const start = () => {
      signal?.removeEventListener('abort', leave)
      resolve()
    }
    const leave = () => {
      queue.splice(queue.indexOf(start), 1)
      reject(cancelled())
    }
    queue.push(start)
    signal?.addEventListener('abort', leave, { once: true })
  })
  active++
}

function release(): void {
  active--
  queue.shift()?.()
}

export const runAI: AIRunner = async (input, options) => {
  const queuedAt = performance.now()
  await acquire(options?.signal)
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
  // Images embedded in screen html stay out of the prompt.
  const { restore, ...masked } = maskDataUrls(input)
  const off = bridge.ai.onEvent((e) => {
    if (e.runId !== runId) return
    if (e.type === 'done' && e.limits?.length) usePlanLimits.getState().set(provider, e.limits)
    if (e.type === 'delta') {
      if (firstTextAt === null) firstTextAt = performance.now()
      text += e.text
      options?.onDelta?.(restore(text))
    }
  })
  // Stop takes effect at once: don't wait for the provider's process to exit.
  let onAbort = () => {}
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => {
      void bridge.ai.cancel(runId)
      reject(cancelled())
    }
  })
  options?.signal?.addEventListener('abort', onAbort, { once: true })
  try {
    if (options?.signal?.aborted) throw cancelled()
    // Faster drafts: low reasoning effort unless the engine asked for a specific one.
    const effort = input.effort ?? (settings.generationSpeed === 'fast' ? 'low' : undefined)
    const run = bridge.ai.run({
      runId,
      provider,
      model,
      ...input,
      ...masked,
      ...(effort ? { effort } : {}),
    })
    const res = await Promise.race([run, aborted])
    if (timedOut) throw new GenerationTimeoutError(timeoutSec)
    ok = true
    text = res.text
    return restore(res.text)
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
      promptChars: masked.system.length + masked.prompt.length,
      outputChars: text.length,
      ok,
    })
    clearTimeout(timer)
    off()
    options?.signal?.removeEventListener('abort', onAbort)
    release()
  }
}
