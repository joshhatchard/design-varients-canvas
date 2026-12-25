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
import { ProjectHome } from './ProjectHome'

let bridge: ReturnType<typeof createFakeBridge>

beforeEach(() => {
  bridge = createFakeBridge()
  setBridge(bridge)
  useHomeDetails.setState({ details: {} })
  useProject.setState({ project: null })
  useUI.setState({ route: { name: 'home' }, interviewOpen: false })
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

const next = () => fireEvent.click(screen.getByRole('button', { name: /Set up Variant|Continue/ }))

describe('first-run onboarding', () => {
  it('shows on first run without blocking New project', async () => {
    render(<ProjectHome />)
    expect(screen.getByTestId('onboarding')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Welcome to Variant' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('new-project'))
    await waitFor(() => expect(useUI.getState().interviewOpen).toBe(true))
    expect(useSettings.getState().settings.onboardingCompleted).toBe(true)
  })

  it('stays hidden once completed, and before settings load', () => {
    useSettings.setState({ loaded: false })
    const { unmount } = render(<ProjectHome />)
    expect(screen.queryByTestId('onboarding')).toBeNull()
    unmount()
    useSettings.setState((s) => ({
      loaded: true,
      settings: { ...s.settings, onboardingCompleted: true },
    }))
    render(<ProjectHome />)
    expect(screen.queryByTestId('onboarding')).toBeNull()
  })

  it('skip hides it for good', async () => {
    render(<ProjectHome />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip setup' }))
    await waitFor(() => expect(screen.queryByTestId('onboarding')).toBeNull())
    expect(bridge.saved.at(-1)?.onboardingCompleted).toBe(true)
  })

  it('walks through engine, variants and a template', async () => {
    render(<ProjectHome />)
    next()
    // Engine step: detection, choose the offline demo and test it.
    await screen.findByRole('heading', { name: 'Which AI should design for you?' })
    fireEvent.click(await screen.findByRole('radio', { name: /Offline demo/ }))
    await waitFor(() => expect(useSettings.getState().settings.provider).toBe('mock'))
    fireEvent.click(screen.getByRole('button', { name: 'Test Offline demo' }))
    expect(await screen.findByText(/Working, answered in/)).toBeInTheDocument()
    next()
    // Variants step.
    fireEvent.click(screen.getByRole('radio', { name: '4' }))
    await waitFor(() => expect(useSettings.getState().settings.variantCount).toBe(4))
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }))
    await waitFor(() => expect(useSettings.getState().settings.theme).toBe('light'))
    next()
    // Start step: a template opens a ready project and finishes setup.
    await screen.findByRole('heading', { name: 'Start your first project' })
    fireEvent.click(screen.getAllByTestId('template-mobile-app')[0]!)
    await waitFor(() => expect(useUI.getState().route.name).toBe('project'))
    expect(useProject.getState().project?.screens).toHaveLength(2)
    expect(useSettings.getState().settings.onboardingCompleted).toBe(true)
  })

  it('shows the API key field when that engine is picked', async () => {
    render(<ProjectHome />)
    next()
    fireEvent.click(await screen.findByRole('radio', { name: /Anthropic API key/ }))
    const key = await screen.findByLabelText('Anthropic API key')
    fireEvent.change(key, { target: { value: ' sk-ant-test ' } })
    await waitFor(() =>
      expect(useSettings.getState().settings.providers.anthropic.apiKey).toBe('sk-ant-test'),
    )
  })
})
