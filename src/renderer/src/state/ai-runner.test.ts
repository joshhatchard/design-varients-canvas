import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DvBridge } from '@shared/bridge'
import { setBridge } from '../platform'
import { GenerationTimeoutError, runAI } from './ai-runner'
import { useSettings } from './settings-store'

afterEach(() => {
  setBridge(null)
  vi.useRealTimers()
})

function fakeBridge(runImpl: (req: { runId: string }) => Promise<{ runId: string; text: string }>) {
  const cancel = vi.fn(async () => {})
  const bridge = {
    ai: { run: runImpl, cancel, onEvent: () => () => {} },
  } as unknown as DvBridge
  setBridge(bridge)
  return { cancel }
}

describe('runAI', () => {
  it('returns the provider text', async () => {
    fakeBridge(async (req) => ({ runId: req.runId, text: 'hello' }))
    await expect(runAI({ system: 's', prompt: 'p' })).resolves.toBe('hello')
  })

  it('stops a run that passes the generation timeout', async () => {
    vi.useFakeTimers()
    useSettings.setState((s) => ({
      settings: { ...s.settings, provider: 'mock', generationTimeoutSec: 2 },
    }))
    let reject: (e: Error) => void = () => {}
    const { cancel } = fakeBridge(
      () => new Promise((_res, rej) => (reject = rej as (e: Error) => void)),
    )
    cancel.mockImplementation(async () => reject(new DOMException('Cancelled', 'AbortError')))
    const p = runAI({ system: 's', prompt: 'p' })
    const assertion = expect(p).rejects.toBeInstanceOf(GenerationTimeoutError)
    await vi.advanceTimersByTimeAsync(2100)
    await assertion
    expect(cancel).toHaveBeenCalled()
  })
})
