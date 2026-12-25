import { afterEach, describe, expect, it, vi } from 'vitest'
import { idb, memoryBackend, resetIdbForTests } from './idb'

afterEach(() => {
  vi.unstubAllGlobals()
  resetIdbForTests()
})

describe('web key-value store', () => {
  it('memory backend round-trips and copies values', async () => {
    const m = memoryBackend()
    const v = { a: [1] }
    await m.set('k', v)
    v.a.push(2)
    expect(await m.get('k')).toEqual({ a: [1] })
    expect(await m.keys()).toEqual(['k'])
    await m.del('k')
    expect(await m.get('k')).toBeUndefined()
  })

  it('falls back to memory when IndexedDB throws', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await idb.set('settings', { x: 1 })
    expect(await idb.get('settings')).toEqual({ x: 1 })
    expect(await idb.persistent()).toBe(false)
  })
})
