import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DEFAULT_SETTINGS } from '@shared/types'
import { setBridge } from '../../platform'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { useCheatSheet } from './cheat-sheet-store'
import { SettingsDialog } from './SettingsDialog'
import { createFakeBridge } from './test-utils'

let bridge: ReturnType<typeof createFakeBridge>

beforeEach(() => {
  bridge = createFakeBridge()
  setBridge(bridge)
  useSettings.setState({ settings: structuredClone(DEFAULT_SETTINGS), providers: [], loaded: true })
  useUI.setState({ settings: { open: true, tab: 'general' } })
})
afterEach(() => {
  cleanup()
  useCheatSheet.setState({ open: false })
  setBridge(null)
})

describe('SettingsDialog', () => {
  it('renders nothing when closed', () => {
    useUI.setState({ settings: { open: false, tab: 'general' } })
    useCheatSheet.setState({ open: false })
    render(<SettingsDialog />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('switches sections and closes on Escape', () => {
    render(<SettingsDialog />)
    expect(screen.getByRole('heading', { name: 'Appearance', level: 2 })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Generation' }))
    expect(screen.getByRole('heading', { name: 'Generation', level: 2 })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Data & privacy' }))
    expect(screen.getByRole('heading', { name: 'Data & privacy', level: 2 })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(useUI.getState().settings.open).toBe(false)
  })

  it('changes the theme and saves it', async () => {
    render(<SettingsDialog />)
    fireEvent.click(screen.getByRole('radio', { name: /Light/ }))
    await waitFor(() => expect(bridge.saved.at(-1)?.theme).toBe('light'))
    expect(useSettings.getState().settings.theme).toBe('light')
  })

  it('sets the variant count', async () => {
    useUI.setState({ settings: { open: true, tab: 'generation' } })
    render(<SettingsDialog />)
    fireEvent.change(screen.getByLabelText('Variants per request'), { target: { value: '5' } })
    await waitFor(() => expect(bridge.saved.at(-1)?.variantCount).toBe(5))
  })

  it('detects engines and runs a test for one', async () => {
    useUI.setState({ settings: { open: true, tab: 'ai' } })
    render(<SettingsDialog />)
    await screen.findByText(/Ready/)
    fireEvent.click(screen.getByRole('button', { name: 'Test Offline demo' }))
    expect(await screen.findByText(/Test passed · replied in/)).toBeInTheDocument()
    // Codex isn't installed, so its card offers the install guide instead of a test.
    expect(screen.queryByRole('button', { name: 'Test Codex' })).toBeNull()
    expect(screen.getAllByRole('button', { name: /Install/ }).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Test Claude Code' }))
    expect(await screen.findByText(/Test failed: claude-code is not installed/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Offline demo' }))
    await waitFor(() => expect(useSettings.getState().settings.provider).toBe('mock'))
  })

  it('sets a fallback engine, never the default itself', async () => {
    useUI.setState({ settings: { open: true, tab: 'ai' } })
    render(<SettingsDialog />)
    const select = screen.getByLabelText('Fallback engine') as HTMLSelectElement
    expect([...select.options].map((o) => o.value)).toEqual(['none', 'codex', 'anthropic', 'mock'])
    fireEvent.change(select, { target: { value: 'anthropic' } })
    await waitFor(() => expect(useSettings.getState().settings.fallbackProvider).toBe('anthropic'))
    fireEvent.click(screen.getByRole('radio', { name: 'Anthropic API key' }))
    await waitFor(() => expect(useSettings.getState().settings.provider).toBe('anthropic'))
    expect(useSettings.getState().settings.fallbackProvider).toBeUndefined()
  })

  it('applies the accent colour and density to the page', async () => {
    render(<SettingsDialog />)
    fireEvent.click(screen.getByRole('radio', { name: 'Violet' }))
    await waitFor(() => expect(useSettings.getState().settings.ui?.accent).toBe('violet'))
    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--color-brand')).not.toBe(''),
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Comfortable' }))
    await waitFor(() =>
      expect(document.documentElement.getAttribute('data-density')).toBe('comfortable'),
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Blue' }))
    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--color-brand')).toBe(''),
    )
  })

  it('sets parallel jobs and timeout', async () => {
    useUI.setState({ settings: { open: true, tab: 'ai' } })
    render(<SettingsDialog />)
    fireEvent.click(screen.getByRole('button', { name: 'Increase Max parallel jobs' }))
    await waitFor(() => expect(useSettings.getState().settings.maxConcurrency).toBe(4))
    fireEvent.change(screen.getByLabelText('Timeout'), { target: { value: '600' } })
    await waitFor(() => expect(useSettings.getState().settings.generationTimeoutSec).toBe(600))
    fireEvent.click(screen.getByRole('switch', { name: 'Run generations in parallel' }))
    await waitFor(() => expect(useSettings.getState().settings.maxConcurrency).toBe(1))
  })

  it('shows the changelog and opens the shortcut cheat sheet', async () => {
    useUI.setState({ settings: { open: true, tab: 'about' } })
    render(<SettingsDialog />)
    expect(screen.getByText(/Version 0\.1\.0/, { selector: 'span' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show' }))
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
    expect(screen.getByText('Zoom to fit')).toBeInTheDocument()
  })

  it('opens the cheat sheet with ? when closed', async () => {
    useUI.setState({ settings: { open: false, tab: 'general' } })
    render(<SettingsDialog />)
    fireEvent.keyDown(window, { key: '?', code: 'Slash', shiftKey: true })
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
  })

  it('records a new shortcut', async () => {
    useUI.setState({ settings: { open: true, tab: 'shortcuts' } })
    render(<SettingsDialog />)
    fireEvent.click(screen.getByRole('button', { name: 'Change shortcut for Hand tool' }))
    expect(screen.getByText('Press keys…')).toBeInTheDocument()
    act(() => {
      fireEvent.keyDown(window, { key: 'j', code: 'KeyJ' })
    })
    await waitFor(() =>
      expect(useSettings.getState().settings.shortcuts).toEqual({ 'tool.hand': 'j' }),
    )
    // Recording swallowed the key, so settings stayed open.
    expect(useUI.getState().settings.open).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Reset Hand tool' }))
    await waitFor(() => expect(useSettings.getState().settings.shortcuts).toEqual({}))
  })

  it('Escape while recording cancels instead of closing', () => {
    useUI.setState({ settings: { open: true, tab: 'shortcuts' } })
    render(<SettingsDialog />)
    fireEvent.click(screen.getByRole('button', { name: 'Change shortcut for Move tool' }))
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
    expect(screen.queryByText('Press keys…')).toBeNull()
    expect(useUI.getState().settings.open).toBe(true)
  })

  it('resets settings after confirming', async () => {
    useSettings.setState((s) => ({ settings: { ...s.settings, variantCount: 6 } }))
    useUI.setState({ settings: { open: true, tab: 'privacy' } })
    render(<SettingsDialog />)
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset' }).at(-1)!)
    await waitFor(() => expect(useSettings.getState().settings.variantCount).toBe(3))
  })
})
