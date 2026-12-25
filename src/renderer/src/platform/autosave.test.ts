import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutosaveController, type SaveStatus } from './autosave'

interface Doc {
  id: string
  v: number
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function setup(save: (d: Doc) => Promise<void> = async () => {}) {
  const saved: Doc[] = []
  const statuses: SaveStatus['state'][] = []
  const ctl = createAutosaveController<Doc>({
    save: async (d) => {
      await save(d)
      saved.push(d)
    },
    keyOf: (d) => d.id,
    delayMs: 100,
    maxWaitMs: 1000,
    retryMs: [500, 2000],
    onStatus: (s) => statuses.push(s.state),
  })
  return { ctl, saved, statuses }
}

describe('autosave controller', () => {
  it('debounces bursts into one save of the newest doc', async () => {
    const { ctl, saved } = setup()
    ctl.schedule({ id: 'a', v: 1 })
    await vi.advanceTimersByTimeAsync(50)
    ctl.schedule({ id: 'a', v: 2 })
    await vi.advanceTimersByTimeAsync(50)
    ctl.schedule({ id: 'a', v: 3 })
    expect(saved).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(100)
    expect(saved).toEqual([{ id: 'a', v: 3 }])
    expect(ctl.status().state).toBe('saved')
  })

  it('still saves during a long stream of changes (maxWait)', async () => {
    const { ctl, saved } = setup()
    for (let i = 0; i < 30; i++) {
      ctl.schedule({ id: 'a', v: i })
      await vi.advanceTimersByTimeAsync(50)
    }
    // 1500ms of changes every 50ms: debounce alone would never fire.
    expect(saved.length).toBeGreaterThanOrEqual(1)
  })

  it('never overlaps saves and saves changes made during a save afterwards', async () => {
    let running = 0
    let maxRunning = 0
    const { ctl, saved } = setup(async () => {
      running++
      maxRunning = Math.max(maxRunning, running)
      await new Promise((r) => setTimeout(r, 300))
      running--
    })
    ctl.schedule({ id: 'a', v: 1 })
    await vi.advanceTimersByTimeAsync(150) // save of v1 running
    ctl.schedule({ id: 'a', v: 2 })
    await vi.advanceTimersByTimeAsync(1000)
    expect(maxRunning).toBe(1)
    expect(saved.map((d) => d.v)).toEqual([1, 2])
  })

  it('retries failed saves with backoff and keeps the newest doc', async () => {
    let fail = 2
    const { ctl, saved, statuses } = setup(async () => {
      if (fail-- > 0) throw new Error('disk full')
    })
    ctl.schedule({ id: 'a', v: 1 })
    await vi.advanceTimersByTimeAsync(100)
    expect(ctl.status()).toMatchObject({ state: 'error', error: 'disk full' })
    ctl.schedule({ id: 'a', v: 2 }) // edit while in error: retry still armed
    await vi.advanceTimersByTimeAsync(500) // retry 1 fails
    expect(saved).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(2000) // retry 2 succeeds
    expect(saved).toEqual([{ id: 'a', v: 2 }])
    expect(statuses).toContain('error')
    expect(ctl.status().state).toBe('saved')
  })

  it('saves the previous project when another one is scheduled', async () => {
    const { ctl, saved } = setup(async () => {
      await new Promise((r) => setTimeout(r, 10))
    })
    ctl.schedule({ id: 'a', v: 1 })
    ctl.schedule({ id: 'b', v: 1 })
    await vi.advanceTimersByTimeAsync(100)
    expect(saved.map((d) => d.id).sort()).toEqual(['a', 'b'])
  })

  it('keeps the other project when switching mid-save', async () => {
    const { ctl, saved } = setup(async () => {
      await new Promise((r) => setTimeout(r, 300))
    })
    ctl.schedule({ id: 'a', v: 1 })
    await vi.advanceTimersByTimeAsync(150) // a v1 saving
    ctl.schedule({ id: 'a', v: 2 })
    ctl.schedule({ id: 'b', v: 1 })
    await vi.advanceTimersByTimeAsync(2000)
    expect(saved).toEqual([
      { id: 'a', v: 1 },
      { id: 'a', v: 2 },
      { id: 'b', v: 1 },
    ])
  })

  it('flush saves immediately and waits for it', async () => {
    const { ctl, saved } = setup()
    ctl.schedule({ id: 'a', v: 1 })
    await ctl.flush()
    expect(saved).toEqual([{ id: 'a', v: 1 }])
    await vi.advanceTimersByTimeAsync(500)
    expect(saved).toHaveLength(1)
  })

  it('flush rejects when the save fails', async () => {
    const { ctl } = setup(async () => {
      throw new Error('nope')
    })
    ctl.schedule({ id: 'a', v: 1 })
    await expect(ctl.flush()).rejects.toThrow('nope')
    ctl.dispose()
  })

  it('cancel drops pending changes', async () => {
    const { ctl, saved } = setup()
    ctl.schedule({ id: 'a', v: 1 })
    ctl.cancel()
    await vi.advanceTimersByTimeAsync(500)
    expect(saved).toHaveLength(0)
    expect(ctl.status().state).toBe('idle')
  })
})
