import { describe, expect, it } from 'vitest'
import { createDesignSystem } from '@shared/design-system/defaults'
import { PROJECT_SCHEMA_VERSION, type Project } from '@shared/types'
import { createKvTrash, type KV } from './trash'

function memoryKv(): KV & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>()
  return {
    map,
    get: async <T>(k: string) => map.get(k) as T | undefined,
    set: async (k, v) => void map.set(k, structuredClone(v)),
    del: async (k) => void map.delete(k),
    keys: async () => [...map.keys()],
  }
}

const project = (id: Project['id'], name: string = id): Project => ({
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id,
  name,
  onboarded: false,
  designSystem: createDesignSystem(),
  screens: [],
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
})

describe('web trash', () => {
  it('moves deleted projects to the trash and restores them', async () => {
    const kv = memoryKv()
    let t = 1000
    const trash = createKvTrash(kv, { now: () => (t += 1000) })
    await kv.set('project:prj_a', project('prj_a', 'Alpha'))
    await trash.trash('prj_a')
    expect(kv.map.has('project:prj_a')).toBe(false)
    const [item] = await trash.list()
    expect(item).toMatchObject({ id: 'prj_a', name: 'Alpha', screenCount: 0 })
    expect(item!.deletedAt).toBe(new Date(2000).toISOString())
    const restored = await trash.restore(item!.trashId)
    expect(restored?.id).toBe('prj_a')
    expect(kv.map.has('project:prj_a')).toBe(true)
    expect(await trash.list()).toHaveLength(0)
  })

  it('restores a second copy under a new id instead of overwriting', async () => {
    const kv = memoryKv()
    const trash = createKvTrash(kv)
    await kv.set('project:prj_a', project('prj_a', 'Alpha'))
    await kv.set('trash:prj_a-5', project('prj_a', 'Alpha'))
    const restored = await trash.restore('trash:prj_a-5')
    expect(restored?.id).not.toBe('prj_a')
    expect(restored?.name).toBe('Alpha (restored)')
  })

  it('keeps only the newest entries and deletes forever', async () => {
    const kv = memoryKv()
    let t = 0
    const trash = createKvTrash(kv, { limit: 2, now: () => ++t })
    for (const id of ['prj_a', 'prj_b', 'prj_c'] as const) {
      await kv.set(`project:${id}`, project(id))
      await trash.trash(id)
    }
    const list = await trash.list()
    expect(list.map((x) => x.id)).toEqual(['prj_c', 'prj_b'])
    await trash.deleteForever(list[0]!.trashId)
    expect((await trash.list()).map((x) => x.id)).toEqual(['prj_b'])
  })

  it('ignores handles that are not trash keys', async () => {
    const kv = memoryKv()
    await kv.set('project:prj_a', project('prj_a'))
    const trash = createKvTrash(kv)
    expect(await trash.restore('project:prj_a')).toBeNull()
    await trash.deleteForever('project:prj_a')
    expect(kv.map.has('project:prj_a')).toBe(true)
  })
})
