import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DvBridge } from '@shared/bridge'
import { createDesignSystem } from '@shared/design-system/defaults'
import { serializeProjectFile } from '@shared/persistence/project-file'
import { PROJECT_SCHEMA_VERSION, type Project, type TrashedProjectSummary } from '@shared/types'
import { setBridge } from '../../platform'
import { RecentlyDeletedDialog } from './RecentlyDeletedDialog'
import { importProjectFile } from './import-project'

const project: Project = {
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id: 'prj_a',
  name: 'Alpha',
  onboarded: false,
  designSystem: createDesignSystem(),
  screens: [],
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}

afterEach(() => {
  cleanup()
  setBridge(null)
})

describe('RecentlyDeletedDialog', () => {
  it('lists trashed projects and restores one', async () => {
    let trash: TrashedProjectSummary[] = [
      {
        trashId: 'prj_a-1',
        id: 'prj_a',
        name: 'Alpha',
        screenCount: 2,
        deletedAt: '2026-01-02T00:00:00Z',
      },
    ]
    const restore = vi.fn(async () => {
      trash = []
      return project
    })
    setBridge({
      projects: { listTrash: async () => trash, restore, deleteForever: vi.fn() },
    } as unknown as DvBridge)
    const onRestored = vi.fn()
    render(<RecentlyDeletedDialog open onClose={() => {}} onRestored={onRestored} />)
    expect(await screen.findByText('Alpha')).toBeInTheDocument()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Restore Alpha' }))
    })
    expect(restore).toHaveBeenCalledWith('prj_a-1')
    expect(onRestored).toHaveBeenCalled()
    await waitFor(() => expect(screen.getByText('Nothing has been deleted.')).toBeInTheDocument())
  })
})

describe('importProjectFile', () => {
  it('saves an imported project under a new id', async () => {
    const save = vi.fn(async () => {})
    setBridge({
      projects: { save },
      files: {
        openText: async () => ({ name: 'a.variant.json', text: serializeProjectFile(project) }),
      },
    } as unknown as DvBridge)
    const p = await importProjectFile()
    expect(p?.name).toBe('Alpha')
    expect(p?.id).not.toBe('prj_a')
    expect(save).toHaveBeenCalledWith(p)
  })

  it('returns null for a bad file', async () => {
    setBridge({
      projects: { save: vi.fn() },
      files: { openText: async () => ({ name: 'x.json', text: '{}' }) },
    } as unknown as DvBridge)
    expect(await importProjectFile()).toBeNull()
  })
})
