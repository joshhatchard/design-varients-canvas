import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { DvBridge } from '@shared/bridge'
import { DEFAULT_SETTINGS, type Project } from '@shared/types'
import { summarizeRaw } from '@shared/persistence/schema'
import { setBridge } from '../../platform'
import { createEmptyProject, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { on } from '../../lib/event-bus'
import { useHomeDetails } from './home-store'
import { ProjectHome } from './ProjectHome'
import { AppShell } from '../../app/AppShell'
import { useProjectsList } from '../../app/projects-list'

/** Home as the app shows it: the app sidebar beside the home page. */
const renderHome = () =>
  render(
    <AppShell>
      <ProjectHome />
    </AppShell>,
  )

function fakeBridge(initial: Project[]) {
  const store = new Map(initial.map((p) => [p.id, structuredClone(p)]))
  const trash = new Map<string, Project>()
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
      delete: async (id) => {
        const p = store.get(id)
        if (p) trash.set(`t-${id}`, p)
        store.delete(id)
      },
      listTrash: async () =>
        [...trash.entries()].map(([trashId, p]) => ({
          trashId,
          id: p.id,
          name: p.name,
          screenCount: p.screens.length,
          deletedAt: '2026-12-25T10:00:00.000Z',
        })),
      restore: async (trashId) => {
        const p = trash.get(trashId)
        if (!p) return null
        trash.delete(trashId)
        store.set(p.id, p)
        return structuredClone(p)
      },
      deleteForever: async (trashId) => void trash.delete(trashId),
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
  return { bridge, store, trash }
}

function project(name: string, updatedAt: string): Project {
  return { ...createEmptyProject(name), updatedAt }
}

let store: Map<string, Project>
let trash: Map<string, Project>

beforeEach(() => {
  const f = fakeBridge([
    project('Banking app', '2026-12-20T10:00:00.000Z'),
    project('Agency site', '2026-12-24T10:00:00.000Z'),
  ])
  store = f.store
  trash = f.trash
  setBridge(f.bridge)
  useHomeDetails.setState({ details: {} })
  useProject.setState({ project: null })
  useProjectsList.setState({ projects: null, trashCount: 0 })
  useUI.setState({
    route: { name: 'home' },
    interviewOpen: false,
    homeSection: 'recents',
    leftPanelOpen: true,
  })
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
  it('lists recent projects newest first; search jumps to All projects', async () => {
    renderHome()
    await screen.findAllByText('Agency site')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(
      /^Good (morning|afternoon|evening)$/,
    )
    expect(cardNames()).toEqual(['Open Agency site', 'Open Banking app'])
    fireEvent.change(screen.getByLabelText('Search projects'), { target: { value: 'bank' } })
    expect(screen.getByRole('heading', { name: 'All projects' })).toBeInTheDocument()
    expect(cardNames()).toEqual(['Open Banking app'])
    fireEvent.change(screen.getByLabelText('Search projects'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Sort projects'), { target: { value: 'name' } })
    expect(cardNames()).toEqual(['Open Agency site', 'Open Banking app'])
  })

  it('the prompt box starts a named project and hands the prompt to the chat', async () => {
    const seen: string[] = []
    const off = on('chat/focus-input', (e) => seen.push(e.prefill ?? ''))
    renderHome()
    await screen.findAllByText('Agency site')
    const box = screen.getByLabelText('Describe what to design')
    fireEvent.change(box, { target: { value: 'a pricing page for a yoga studio' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useProject.getState().project?.name).toBe('Pricing page for a yoga')
    expect(useUI.getState().interviewOpen).toBe(true)
    await waitFor(() => expect(seen).toEqual(['a pricing page for a yoga studio']))
    off()
  })

  it('new project opens the interview (e2e hook)', async () => {
    renderHome()
    fireEvent.click(await screen.findByTestId('new-project'))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useUI.getState().interviewOpen).toBe(true)
    expect(store.size).toBe(3)
  })

  it('starts from a template with screens and skips the interview', async () => {
    renderHome()
    fireEvent.click((await screen.findAllByTestId('template-saas'))[0]!)
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    const p = useProject.getState().project!
    expect(p.name).toBe('SaaS website')
    expect(p.screens.map((s) => s.name)).toEqual(['Home', 'Pricing'])
    expect(useUI.getState().interviewOpen).toBe(false)
  })

  it('opens a project', async () => {
    renderHome()
    fireEvent.click(await screen.findByRole('button', { name: 'Open Banking app' }))
    await waitFor(() => expect(useProject.getState().project?.name).toBe('Banking app'))
    expect(useUI.getState().route.name).toBe('project')
  })

  it('renames, duplicates and deletes from the card menu', async () => {
    renderHome()
    await screen.findAllByText('Banking app')
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Banking app' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    const input = screen.getByLabelText('Project name')
    fireEvent.change(input, { target: { value: 'Wallet app' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect((await screen.findAllByText('Wallet app')).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Wallet app' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }))
    expect((await screen.findAllByText('Wallet app copy')).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Agency site' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to trash' }),
    )
    await waitFor(() =>
      expect(within(screen.getByRole('main')).queryAllByText('Agency site')).toHaveLength(0),
    )
    expect([...store.values()].map((p) => p.name).sort()).toEqual(['Wallet app', 'Wallet app copy'])
  })

  it('restores from the trash and deletes for good', async () => {
    renderHome()
    await screen.findAllByText('Banking app')
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Banking app' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to trash' }),
    )
    await waitFor(() =>
      expect(within(screen.getByRole('main')).queryAllByText('Banking app')).toHaveLength(0),
    )

    fireEvent.click(screen.getByRole('button', { name: /^Trash/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Restore Banking app' }))
    await waitFor(() => expect(screen.getByText('Trash is empty')).toBeInTheDocument())
    expect([...store.values()].map((p) => p.name)).toContain('Banking app')

    fireEvent.click(screen.getByRole('button', { name: /^All projects/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'More actions for Agency site' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to trash' }),
    )
    await waitFor(() => expect(trash.size).toBe(1))
    fireEvent.click(screen.getByRole('button', { name: /^Trash/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Empty trash' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Empty trash' }))
    await waitFor(() => expect(trash.size).toBe(0))
    expect(await screen.findByText('Trash is empty')).toBeInTheDocument()
  })

  it('shows design systems and starts a project from one', async () => {
    renderHome()
    await screen.findAllByText('Agency site')
    fireEvent.click(screen.getByRole('button', { name: /^Design systems/ }))
    // Both projects use the default tokens, so they share one system card.
    const cards = await screen.findAllByTestId('design-system-card')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('2 projects')
    fireEvent.click(within(cards[0]!).getByRole('button', { name: /^More actions for/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'New project with this system' }))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useProject.getState().project?.onboarded).toBe(true)
  })

  it('shows the first-launch page with no projects', async () => {
    setBridge(fakeBridge([]).bridge)
    renderHome()
    expect(
      await screen.findByRole('heading', { name: 'Design screens by talking' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /(Connect|Change) engine/ }))
    expect(screen.getByTestId('connect-engine')).toBeInTheDocument()
  })

  it('⌘N starts a project and ⌘K focuses search', async () => {
    renderHome()
    await screen.findAllByText('Agency site')
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    expect(screen.getByLabelText('Search projects')).toHaveFocus()
    fireEvent.keyDown(window, { key: 'n', ctrlKey: true })
    await waitFor(() => expect(useUI.getState().interviewOpen).toBe(true))
  })
})
