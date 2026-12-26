import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DEFAULT_SETTINGS } from '@shared/types'
import { setBridge } from '../../platform'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { createFakeBridge } from '../settings/test-utils'
import { useHomeDetails } from './home-store'
import { useOnboarding } from './onboarding-store'
import { ProjectHome } from './ProjectHome'
import { AppShell } from '../../app/AppShell'
import { useProjectsList } from '../../app/projects-list'

/** Home as the app shows it: the app sidebar (engine card, engine setup) beside the home page. */
const renderHome = () =>
  render(
    <AppShell>
      <ProjectHome />
    </AppShell>,
  )

let bridge: ReturnType<typeof createFakeBridge>

beforeEach(() => {
  bridge = createFakeBridge()
  setBridge(bridge)
  useHomeDetails.setState({ details: {} })
  useProject.setState({ project: null })
  useUI.setState({ route: { name: 'home' }, interviewOpen: false, leftPanelOpen: true })
  useProjectsList.setState({ projects: null, trashCount: 0 })
  useOnboarding.setState({ open: false })
  useSettings.setState({
    settings: { ...structuredClone(DEFAULT_SETTINGS), onboardingCompleted: false },
    loaded: true,
    providers: [],
  })
})
afterEach(() => {
  cleanup()
  setBridge(null)
})

describe('first launch and engine setup', () => {
  it('never opens by itself, so New project works on a fresh install', async () => {
    renderHome()
    await screen.findByTestId('first-launch')
    expect(screen.queryByTestId('connect-engine')).toBeNull()
    fireEvent.click(screen.getByTestId('new-project'))
    await waitFor(() => expect(useUI.getState().interviewOpen).toBe(true))
    expect(useSettings.getState().settings.onboardingCompleted).toBe(true)
  })

  it('the sidebar engine card shows a missing engine and opens setup', async () => {
    renderHome()
    expect(await screen.findByText('No AI engine linked yet')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Link an engine' }))
    expect(screen.getByTestId('connect-engine')).toBeInTheDocument()
  })

  it('picks and tests an engine, then Continue starts a project', async () => {
    renderHome()
    await screen.findByTestId('first-launch')
    fireEvent.click(screen.getByRole('button', { name: /Connect engine/ }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Offline demo' }))
    await waitFor(() => expect(useSettings.getState().settings.provider).toBe('mock'))
    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))
    expect(await screen.findByText(/Connection works/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useUI.getState().interviewOpen).toBe(true)
    expect(useSettings.getState().settings.onboardingCompleted).toBe(true)
  })

  it('shows the API key box for the API engine, and Skip closes', async () => {
    useOnboarding.setState({ open: true })
    renderHome()
    fireEvent.click(await screen.findByRole('radio', { name: 'Anthropic API key' }))
    const key = await screen.findByLabelText('API key')
    fireEvent.change(key, { target: { value: ' sk-ant-test ' } })
    await waitFor(() =>
      expect(useSettings.getState().settings.providers.anthropic.apiKey).toBe('sk-ant-test'),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(screen.queryByTestId('connect-engine')).toBeNull()
    expect(bridge.saved.at(-1)?.onboardingCompleted).toBe(true)
  })

  it('first-launch step 1 shows done once setup is finished', async () => {
    useSettings.setState((s) => ({ settings: { ...s.settings, onboardingCompleted: true } }))
    renderHome()
    expect(await screen.findByRole('button', { name: /Change engine/ })).toBeInTheDocument()
  })
})
