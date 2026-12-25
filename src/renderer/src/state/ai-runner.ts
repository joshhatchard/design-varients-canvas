import { nanoid } from 'nanoid'
import type { AIRunner } from '@shared/ai/runner'
import { getBridge } from '../platform'
import { useSettings } from './settings-store'

/**
 * Builds the engine's AIRunner on top of the bridge: picks the provider and
 * model from settings, limits concurrency, wires streaming and cancellation.
 */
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
  await acquire()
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
  let text = ''
  const off = bridge.ai.onEvent((e) => {
    if (e.runId !== runId) return
    if (e.type === 'delta') {
      text += e.text
      options?.onDelta?.(text)
    }
  })
  const onAbort = () => void bridge.ai.cancel(runId)
  options?.signal?.addEventListener('abort', onAbort, { once: true })
  try {
    if (options?.signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    const res = await bridge.ai.run({ runId, provider, model, ...input })
    return res.text
  } finally {
    off()
    options?.signal?.removeEventListener('abort', onAbort)
    release()
  }
}
