import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDesignSystem } from '@shared/design-system/defaults'
import { idb, memoryBackend, resetIdbForTests } from './idb'
import { createWebBridge } from './web-bridge'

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

  it('preserves library entries across stale and concurrent web settings writes', async () => {
    vi.stubGlobal('indexedDB', undefined)
    const first = createWebBridge()
    const second = createWebBridge()
    const stale = createWebBridge()
    const [firstSettings, secondSettings, staleSettings] = await Promise.all([
      first.settings.load(),
      second.settings.load(),
      stale.settings.load(),
    ])
    const a = createDesignSystem('First')
    const b = createDesignSystem('Second')
    await Promise.all([
      first.settings.save({ ...firstSettings, designSystemLibrary: [a] }, a),
      second.settings.save({ ...secondSettings, designSystemLibrary: [b] }, b),
    ])
    await stale.settings.save({ ...staleSettings, theme: 'light' })

    const edited = { ...a, name: 'Edited' }
    await first.settings.save({ ...firstSettings, designSystemLibrary: [edited] }, edited)
    expect((await stale.settings.load()).designSystemLibrary).toEqual([edited, b])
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
