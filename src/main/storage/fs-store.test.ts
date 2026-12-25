// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FsStore } from './fs-store'
import { createDesignSystem } from '@shared/design-system/defaults'
import { PROJECT_SCHEMA_VERSION, type Project } from '@shared/types/project'
import { DEFAULT_SETTINGS } from '@shared/types/settings'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dv-store-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

function project(id: Project['id'] = 'prj_abc', name = 'A'): Project {
  return {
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
  }
}

describe('FsStore', () => {
  it('round-trips projects and settings', async () => {
    const store = new FsStore(dir)
    await store.saveProject(project())
    expect((await store.listProjects())[0]?.name).toBe('A')
    expect((await store.loadProject('prj_abc'))?.id).toBe('prj_abc')
    await store.deleteProject('prj_abc')
    expect(await store.listProjects()).toHaveLength(0)
    expect((await store.loadSettings()).variantCount).toBe(3)
    await store.saveSettings({ ...DEFAULT_SETTINGS, variantCount: 5 })
    expect((await store.loadSettings()).variantCount).toBe(5)
  })

  it('rejects ids that could escape the folder', async () => {
    const store = new FsStore(dir)
    expect(await store.loadProject('prj_../../etc' as Project['id'])).toBeNull()
    await expect(store.saveProject(project('prj_../x' as Project['id']))).rejects.toThrow()
  })

  it('migrates old files on load', async () => {
    const store = new FsStore(dir)
    await store.saveProject(project())
    const path = join(dir, 'projects', 'prj_abc.json')
    const raw = JSON.parse(await readFile(path, 'utf8'))
    delete raw.schemaVersion
    delete raw.viewport
    await writeFile(path, JSON.stringify(raw))
    const loaded = await store.loadProject('prj_abc')
    expect(loaded?.schemaVersion).toBe(PROJECT_SCHEMA_VERSION)
    expect(loaded?.viewport.zoom).toBeGreaterThan(0)
  })

  it('falls back to the backup when the main file is corrupt', async () => {
    let t = 0
    const store = new FsStore(dir, { backupEveryMs: 0, now: () => (t += 1000) })
    await store.saveProject(project('prj_abc', 'first'))
    await store.saveProject(project('prj_abc', 'second')) // backs up "first"
    await writeFile(join(dir, 'projects', 'prj_abc.json'), '{"truncated":')
    expect((await store.loadProject('prj_abc'))?.name).toBe('first')
    expect((await store.listProjects())[0]?.name).toBe('first')
  })

  it('refuses projects from a newer schema instead of opening the backup', async () => {
    const store = new FsStore(dir, { backupEveryMs: 0 })
    await store.saveProject(project())
    await store.saveProject(project())
    await writeFile(
      join(dir, 'projects', 'prj_abc.json'),
      JSON.stringify({ ...project(), schemaVersion: 999 }),
    )
    await expect(store.loadProject('prj_abc')).rejects.toThrow(/newer version/)
  })

  it('serialises concurrent saves so the last one wins', async () => {
    const store = new FsStore(dir)
    await Promise.all(
      Array.from({ length: 10 }, (_, i) => store.saveProject(project('prj_abc', `v${i}`))),
    )
    expect((await store.loadProject('prj_abc'))?.name).toBe('v9')
    const leftovers = (await readdir(join(dir, 'projects'))).filter((f) => f.endsWith('.tmp'))
    expect(leftovers).toHaveLength(0)
  })

  it('moves deleted projects to trash and can restore them', async () => {
    let t = 0
    const store = new FsStore(dir, { trashLimit: 2, now: () => (t += 1) })
    for (const id of ['prj_a', 'prj_b', 'prj_c'] as const) {
      await store.saveProject(project(id))
      await store.deleteProject(id)
    }
    const trash = await store.listTrash()
    expect(trash.map((x) => x.id)).toEqual(['prj_c', 'prj_b'])
    const restored = await store.restoreFromTrash(trash[0]!.file)
    expect(restored?.id).toBe('prj_c')
    expect((await store.listProjects()).map((p) => p.id)).toEqual(['prj_c'])
    expect(await store.listTrash()).toHaveLength(1)
  })

  it('lists trash with names and restores a duplicate under a new id', async () => {
    let t = 0
    const store = new FsStore(dir, { now: () => (t += 1000) })
    await store.saveProject(project('prj_a', 'Alpha'))
    await store.deleteProject('prj_a')
    const [item] = await store.listTrashSummaries()
    expect(item).toMatchObject({ id: 'prj_a', name: 'Alpha', screenCount: 0 })
    await store.saveProject(project('prj_a', 'Alpha again'))
    const restored = await store.restoreFromTrash(item!.trashId)
    expect(restored?.id).not.toBe('prj_a')
    expect(restored?.name).toBe('Alpha (restored)')
    expect((await store.listProjects()).map((p) => p.name).sort()).toEqual([
      'Alpha (restored)',
      'Alpha again',
    ])
  })

  it('deletes trash entries for good, ignoring unknown ones', async () => {
    const store = new FsStore(dir)
    await store.saveProject(project('prj_a'))
    await store.deleteProject('prj_a')
    await store.deleteFromTrash('../../etc/passwd')
    const [item] = await store.listTrashSummaries()
    await store.deleteFromTrash(item!.trashId)
    expect(await store.listTrashSummaries()).toHaveLength(0)
  })

  it('fills new nested settings defaults over old files', async () => {
    const store = new FsStore(dir)
    await writeFile(join(dir, 'settings.json'), JSON.stringify({ canvas: { showGrid: false } }))
    const s = await store.loadSettings()
    expect(s.canvas.showGrid).toBe(false)
    expect(s.canvas.gridSize).toBe(DEFAULT_SETTINGS.canvas.gridSize)
  })
})
