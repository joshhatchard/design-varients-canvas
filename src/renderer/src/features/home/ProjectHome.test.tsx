import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { DvBridge } from '@shared/bridge'
import { DEFAULT_SETTINGS, type Project } from '@shared/types'
import { summarizeRaw } from '@shared/persistence/schema'
import { setBridge } from '../../platform'
import { createEmptyProject, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useHomeDetails } from './home-store'
import { ProjectHome } from './ProjectHome'

function fakeBridge(initial: Project[]) {
  const store = new Map(initial.map((p) => [p.id, structuredClone(p)]))
  const bridge: DvBridge = {
    platform: 'web',
    os: 'web',
    projects: {
      list: async () =>
        [...store.values()]
          .map((p) => summarizeRaw(p)!)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      load: async (id) => structuredClone(store.get(id) ?? null),
      save: async (p) => void store.set(p.id, structuredClone(p)),
      delete: async (id) => void store.delete(id),
      listTrash: async () => [],
      restore: async () => null,
      deleteForever: async () => {},
    },
    settings: { load: async () => DEFAULT_SETTINGS, save: async () => {} },
    ai: {
      detect: async () => [],
      detectOne: async (id) => ({ id, label: id, available: false }),
      run: async () => ({ runId: '', text: '' }),
      cancel: async () => {},
      onEvent: () => () => {},
    },
    files: { saveAs: async () => null, pickImages: async () => [], openText: async () => null },
    shell: { openExternal: async () => {} },
  }
  return { bridge, store }
}

function project(name: string, updatedAt: string): Project {
  return { ...createEmptyProject(name), updatedAt }
}

let store: Map<string, Project>

beforeEach(() => {
  const f = fakeBridge([
    project('Banking app', '2026-12-20T10:00:00.000Z'),
    project('Agency site', '2026-12-24T10:00:00.000Z'),
  ])
  store = f.store
  setBridge(f.bridge)
  useHomeDetails.setState({ details: {} })
  useProject.setState({ project: null })
  useUI.setState({ route: { name: 'home' }, interviewOpen: false })
})
afterEach(() => {
  cleanup()
  setBridge(null)
})

const cardNames = () =>
  screen.getAllByTestId('project-card').map((c) =>
    within(c)
      .getByRole('button', { name: /^Open / })
      .getAttribute('aria-label'),
  )

describe('ProjectHome', () => {
  it('lists projects newest first and searches', async () => {
    render(<ProjectHome />)
    await screen.findByText('Agency site')
    expect(cardNames()).toEqual(['Open Agency site', 'Open Banking app'])
    fireEvent.change(screen.getByLabelText('Search projects'), { target: { value: 'bank' } })
    expect(cardNames()).toEqual(['Open Banking app'])
    fireEvent.change(screen.getByLabelText('Sort projects'), { target: { value: 'name' } })
    fireEvent.change(screen.getByLabelText('Search projects'), { target: { value: '' } })
    expect(cardNames()).toEqual(['Open Agency site', 'Open Banking app'])
  })

  it('new project opens the interview (e2e hook)', async () => {
    render(<ProjectHome />)
    fireEvent.click(screen.getByTestId('new-project'))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useUI.getState().interviewOpen).toBe(true)
    expect(store.size).toBe(3)
  })

  it('starts from a template with screens and skips the interview', async () => {
    render(<ProjectHome />)
    fireEvent.click(screen.getByTestId('template-saas'))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    const p = useProject.getState().project!
    expect(p.name).toBe('SaaS website')
    expect(p.screens.map((s) => s.name)).toEqual(['Home', 'Pricing'])
    expect(useUI.getState().interviewOpen).toBe(false)
  })

  it('opens a project', async () => {
    render(<ProjectHome />)
    fireEvent.click(await screen.findByRole('button', { name: 'Open Banking app' }))
    await waitFor(() => expect(useProject.getState().project?.name).toBe('Banking app'))
    expect(useUI.getState().route.name).toBe('project')
  })

  it('renames, duplicates and deletes from the card menu', async () => {
    render(<ProjectHome />)
    await screen.findByText('Banking app')
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Banking app' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    const input = screen.getByLabelText('Project name')
    fireEvent.change(input, { target: { value: 'Wallet app' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await screen.findByText('Wallet app')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Wallet app' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }))
    expect(await screen.findByText('Wallet app copy')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Agency site' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('Agency site')).toBeNull())
    expect([...store.values()].map((p) => p.name).sort()).toEqual(['Wallet app', 'Wallet app copy'])
  })

  it('shows design systems and starts a project from one', async () => {
    render(<ProjectHome />)
    await screen.findByText('Agency site')
    fireEvent.click(screen.getByRole('button', { name: 'Design systems' }))
    const cards = await screen.findAllByTestId('design-system-card')
    expect(cards).toHaveLength(2)
    fireEvent.click(within(cards[0]!).getByRole('button', { name: /^New project with/ }))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useProject.getState().project?.onboarded).toBe(true)
  })

  it('shows an empty state with no projects', async () => {
    setBridge(fakeBridge([]).bridge)
    render(<ProjectHome />)
    expect(await screen.findByText('No projects yet')).toBeInTheDocument()
  })
})
