import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Project } from '@shared/types'
import { summarizeRaw } from '@shared/persistence/schema'
import { setBridge } from '../platform'
import { createEmptyProject, useProject } from '../state/project-store'
import { useUI } from '../state/ui-store'
import { createFakeBridge } from '../features/settings/test-utils'
import { useHomeDetails } from '../features/home/home-store'
import { AppShell } from './AppShell'
import { useProjectsList } from './projects-list'
import { RightPanel } from './RightPanel'
import { SIDEBAR_LABEL } from './Sidebar'

function project(name: string, updatedAt: string): Project {
  return { ...createEmptyProject(name), updatedAt }
}

let store: Map<string, Project>

beforeEach(() => {
  const bank = project('Banking app', '2026-12-20T10:00:00.000Z')
  const agency = project('Agency site', '2026-12-24T10:00:00.000Z')
  store = new Map([bank, agency].map((p) => [p.id, p]))
  const bridge = createFakeBridge()
  bridge.projects = {
    ...bridge.projects,
    list: async () => [...store.values()].map((p) => summarizeRaw(p)!),
    load: async (id) => structuredClone(store.get(id) ?? null),
    save: async (p) => void store.set(p.id, structuredClone(p)),
  }
  setBridge(bridge)
  useHomeDetails.setState({ details: {} })
  useProjectsList.setState({ projects: null, trashCount: 0 })
  useProject.setState({ project: null })
  useUI.setState({
    route: { name: 'home' },
    homeSection: 'recents',
    leftPanelOpen: true,
    interviewOpen: false,
    designSystem: { open: false },
  })
})
afterEach(() => {
  cleanup()
  setBridge(null)
})

const renderShell = () =>
  render(
    <AppShell>
      <div data-testid="content" />
    </AppShell>,
  )
const sidebar = () => screen.getByRole('navigation', { name: SIDEBAR_LABEL })
const projectRows = () => within(sidebar()).getAllByTestId('sidebar-project')

describe('app sidebar', () => {
  it('lists home sections and recent projects, newest first', async () => {
    renderShell()
    await waitFor(() => expect(projectRows()).toHaveLength(2))
    expect(projectRows().map((r) => r.textContent)).toEqual(['Agency site', 'Banking app'])
    expect(within(sidebar()).getByRole('button', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    fireEvent.click(within(sidebar()).getByRole('button', { name: /^Templates/ }))
    expect(useUI.getState().homeSection).toBe('templates')
  })

  it('opens a project, shows its pages and renames it in place', async () => {
    renderShell()
    await waitFor(() => expect(projectRows()).toHaveLength(2))
    fireEvent.click(screen.getByRole('button', { name: 'Banking app' }))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useProject.getState().project?.name).toBe('Banking app')
    act(() => void useProject.getState().addScreen({ name: 'Landing' }))

    const open = within(sidebar())
      .getAllByTestId('sidebar-project')
      .find((r) => r.dataset.current === 'true')!
    expect(within(open).getByRole('tree', { name: 'Pages' })).toHaveTextContent('Landing')
    // No home section is current inside a project.
    expect(within(sidebar()).getByRole('button', { name: 'Home' })).not.toHaveAttribute(
      'aria-current',
    )
    // Layers are collapsed by default.
    expect(within(open).getByRole('button', { name: 'Layers' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )

    fireEvent.change(within(open).getByLabelText('Project name'), {
      target: { value: 'Wallet app' },
    })
    expect(useProject.getState().project?.name).toBe('Wallet app')
  })

  it('Home is the first item and opens the dashboard from inside a project', () => {
    useProject.getState().load(store.values().next().value!)
    useUI.setState({ homeSection: 'trash' })
    useUI.getState().goProject()
    renderShell()
    const home = within(sidebar()).getByRole('button', { name: 'Home' })
    expect(home.parentElement!.firstElementChild).toBe(home)
    expect(within(sidebar()).queryByRole('button', { name: 'New project' })).toBeNull()
    fireEvent.click(home)
    expect(useUI.getState().route.name).toBe('home')
    expect(useUI.getState().homeSection).toBe('recents')
    expect(home).toHaveAttribute('aria-current', 'page')
  })

  it('on macOS the logo sits below the window controls row', () => {
    renderShell() // the fake bridge is macOS
    const row = screen.getByRole('button', { name: 'Hide sidebar' }).parentElement!
    const logo = within(sidebar()).getByRole('button', { name: 'Variant' })
    expect(row).not.toContainElement(logo)
    expect(row.compareDocumentPosition(logo)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('a section clicked inside a project goes home to it', async () => {
    useProject.getState().load(store.values().next().value!)
    useUI.getState().goProject()
    renderShell()
    fireEvent.click(within(sidebar()).getByRole('button', { name: /^Design systems/ }))
    expect(useUI.getState().route.name).toBe('home')
    expect(useUI.getState().homeSection).toBe('systems')
  })

  it('collapses and comes back', async () => {
    renderShell()
    fireEvent.click(screen.getByRole('button', { name: 'Hide sidebar' }))
    expect(screen.queryByRole('navigation', { name: SIDEBAR_LABEL })).toBeNull()
    expect(screen.getByTestId('content')).toBeInTheDocument()
    act(() => useUI.getState().toggleLeftPanel())
    expect(sidebar()).toBeInTheDocument()
  })

  it('starts a new project from the app menu', async () => {
    renderShell()
    fireEvent.click(within(sidebar()).getByRole('button', { name: 'Variant' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /^New project/ }))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useUI.getState().interviewOpen).toBe(true)
    expect(store.size).toBe(3)
  })
})

describe('right panel', () => {
  it('is only the agent chat', () => {
    useProject.getState().newProject('Demo')
    render(<RightPanel />)
    expect(screen.getByTestId('chat-input')).toBeInTheDocument()
    expect(screen.queryByText('Inspect')).toBeNull()
    expect(screen.queryByText('Design system')).toBeNull()
  })

  it('old callers asking for the design tab open the design system editor', () => {
    useUI.getState().setRightPanel('design')
    expect(useUI.getState().designSystem.open).toBe(true)
    expect(useUI.getState().rightPanel).toBe('chat')
  })
})
