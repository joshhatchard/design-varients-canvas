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

  it('keeps embedded images out of the prompt and restores them in the answer', async () => {
    const url = `data:image/png;base64,${'A'.repeat(400)}`
    let sent = ''
    fakeBridge(async (req) => {
      sent = (req as unknown as { prompt: string }).prompt
      return { runId: req.runId, text: sent }
    })
    await expect(runAI({ system: 's', prompt: `<img src="${url}">` })).resolves.toBe(
      `<img src="${url}">`,
    )
    expect(sent).not.toContain('AAAA')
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

  it('stops at once when aborted, even if the provider never settles', async () => {
    const run = vi.fn(() => new Promise<never>(() => {}))
    const { cancel } = fakeBridge(run)
    const ac = new AbortController()
    const p = runAI({ system: 's', prompt: 'p' }, { signal: ac.signal })
    await vi.waitFor(() => expect(run).toHaveBeenCalled())
    ac.abort()
    await expect(p).rejects.toThrow('Cancelled')
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('never starts a queued run that was aborted, and keeps the queue moving', async () => {
    const before = useSettings.getState().settings
    useSettings.setState({ settings: { ...before, maxConcurrency: 1, generationTimeoutSec: 0 } })
    const started: ((text: string) => void)[] = []
    fakeBridge(
      (req) =>
        new Promise((resolve) => started.push((text) => resolve({ runId: req.runId, text }))),
    )
    const ac = new AbortController()
    const first = runAI({ system: 's', prompt: '1' })
    const queued = runAI({ system: 's', prompt: '2' }, { signal: ac.signal })
    const third = runAI({ system: 's', prompt: '3' })
    await vi.waitFor(() => expect(started).toHaveLength(1))
    ac.abort()
    await expect(queued).rejects.toThrow('Cancelled')
    expect(started).toHaveLength(1)
    started[0]!('one')
    await expect(first).resolves.toBe('one')
    await vi.waitFor(() => expect(started).toHaveLength(2))
    started[1]!('three')
    await expect(third).resolves.toBe('three')
    useSettings.setState({ settings: before })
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
