import { createMockProvider } from '@shared/ai/providers/mock'
import type { AIRunner } from '@shared/ai/runner'

/** Test helper: an AIRunner backed by the offline mock provider (no network). */
export function mockRunner(): AIRunner {
  const provider = createMockProvider({ delayMs: 0, chunk: 1000 })
  let n = 0
  return async (input, options) => {
    let text = ''
    const ac = new AbortController()
    options?.signal?.addEventListener('abort', () => ac.abort(), { once: true })
    const res = await provider.run(
      { runId: `test_${n++}`, provider: 'mock', ...input },
      (e) => {
        if (e.type === 'delta') {
          text += e.text
          options?.onDelta?.(text)
        }
      },
      ac.signal,
    )
    return res.text
  }
}

/** A runner that always answers with the given text (or throws it if it's an Error). */
export function fixedRunner(...replies: (string | Error)[]): AIRunner & { calls: number } {
  const fn = (async (_input, options) => {
    if (options?.signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    const r = replies[Math.min(fn.calls++, replies.length - 1)]!
    if (r instanceof Error) throw r
    options?.onDelta?.(r)
    return r
  }) as AIRunner & { calls: number }
  fn.calls = 0
  return fn
}
