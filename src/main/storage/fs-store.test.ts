// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises'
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

describe('FsStore', () => {
  it('round-trips projects and settings', async () => {
    const store = new FsStore(dir)
    const p: Project = {
      schemaVersion: PROJECT_SCHEMA_VERSION,
      id: 'prj_abc',
      name: 'A',
      onboarded: false,
      designSystem: createDesignSystem(),
      screens: [],
      chat: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    }
    await store.saveProject(p)
    expect((await store.listProjects())[0]?.name).toBe('A')
    expect((await store.loadProject('prj_abc'))?.id).toBe('prj_abc')
    await store.deleteProject('prj_abc')
    expect(await store.listProjects()).toHaveLength(0)
    expect((await store.loadSettings()).variantCount).toBe(3)
    await store.saveSettings({ ...DEFAULT_SETTINGS, variantCount: 5 })
    expect((await store.loadSettings()).variantCount).toBe(5)
  })
})
