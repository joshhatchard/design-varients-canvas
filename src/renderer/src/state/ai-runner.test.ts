import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DvBridge } from '@shared/bridge'
import { setBridge } from '../platform'
import { GenerationTimeoutError, runAI } from './ai-runner'
import { useSettings } from './settings-store'
import { useRunTimings } from './run-timings'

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

  it('times each run and records it for Settings', async () => {
    useSettings.setState((s) => ({
      settings: { ...s.settings, provider: 'mock', generationTimeoutSec: 0 },
    }))
    useRunTimings.getState().clear()
    fakeBridge(async (req) => ({ runId: req.runId, text: 'abcd' }))
    await runAI({ system: 'sys', prompt: 'prompt', purpose: 'screen' } as never)
    const [r] = useRunTimings.getState().runs
    expect(r).toMatchObject({ purpose: 'screen', ok: true, promptChars: 9, outputChars: 4 })
    expect(r!.totalMs).toBeGreaterThanOrEqual(0)
  })

  it('asks for low effort in faster drafts unless the engine set one', async () => {
    useSettings.setState((s) => ({
      settings: { ...s.settings, provider: 'mock', generationSpeed: 'fast' },
    }))
    const seen: unknown[] = []
    fakeBridge(async (req) => {
      seen.push((req as { effort?: string }).effort)
      return { runId: req.runId, text: '' }
    })
    await runAI({ system: 's', prompt: 'p' })
    await runAI({ system: 's', prompt: 'p', effort: 'high' })
    expect(seen).toEqual(['low', 'high'])
    useSettings.setState((s) => ({ settings: { ...s.settings, generationSpeed: 'quality' } }))
  })
})
