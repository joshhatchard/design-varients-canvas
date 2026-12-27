import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useChat } from './chat-store'
import { ChatPanel } from './ChatPanel'

vi.mock('../../state/ai-runner', async () => {
  const { mockRunner } = await import('../interview/testing')
  return { runAI: mockRunner() }
})

const input = () => screen.getByTestId('chat-input') as HTMLTextAreaElement
const send = (text: string) => {
  fireEvent.change(input(), { target: { value: text } })
  fireEvent.keyDown(input(), { key: 'Enter' })
}

beforeEach(() => {
  useChat.getState().reset()
  useProject.getState().newProject('Demo')
  useSettings.setState({
    settings: { ...structuredClone(DEFAULT_SETTINGS), interviewDepth: 'off' },
  })
})
afterEach(cleanup)

describe('ChatPanel', () => {
  it('sends a page request and offers to show the variants', async () => {
    render(<ChatPanel />)
    send('Add a pricing page')
    expect(await screen.findByRole('button', { name: 'Show variants' })).toBeTruthy()
    expect(screen.getByText('Add a pricing page')).toBeTruthy()
    expect(input().value).toBe('')
  })

  it('answers the page interview with chips', async () => {
    useSettings.setState({
      settings: { ...structuredClone(DEFAULT_SETTINGS), interviewDepth: 'standard' },
    })
    render(<ChatPanel />)
    send('Add a pricing page')
    const card = await screen.findByTestId('page-interview')
    expect(card).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip, design it now' }))
    expect(await screen.findByRole('button', { name: 'Show variants' })).toBeTruthy()
    expect(screen.queryByTestId('page-interview')).toBeNull()
  })

  it('answers the page interview by typing in the composer', async () => {
    useSettings.setState({
      settings: { ...structuredClone(DEFAULT_SETTINGS), interviewDepth: 'standard' },
    })
    render(<ChatPanel />)
    send('Add a pricing page')
    await screen.findByTestId('page-interview')
    expect(input().placeholder).toMatch(/Answer in your own words/)
    send('Three plans, monthly and yearly')
    expect(await screen.findByRole('button', { name: 'Show variants' })).toBeTruthy()
    expect(useProject.getState().project!.screens[0]!.brief?.notes).toContain('monthly and yearly')
  })

  it('shows the slash command menu and completes a command', () => {
    render(<ChatPanel />)
    fireEvent.change(input(), { target: { value: '/he' } })
    expect(screen.getByRole('option', { name: /\/help/ })).toBeTruthy()
    fireEvent.keyDown(input(), { key: 'Tab' })
    expect(input().value).toBe('/help ')
  })

  it('attaches a pasted image and shows it before sending', async () => {
    render(<ChatPanel />)
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'ref.png', { type: 'image/png' })
    fireEvent.paste(input(), { clipboardData: { files: [file], items: [] } })
    await waitFor(() => expect(screen.getByAltText('ref.png')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Remove ref.png' }))
    expect(screen.queryByAltText('ref.png')).toBeNull()
  })

  it('turns a pasted screenshot into a standalone screen from the screenshot button', async () => {
    render(<ChatPanel />)
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'app.png', { type: 'image/png' })
    fireEvent.paste(input(), { clipboardData: { files: [file], items: [] } })
    await waitFor(() => expect(screen.getByAltText('app.png')).toBeTruthy())
    fireEvent.click(screen.getByTestId('chat-screenshot'))
    expect(await screen.findByText(/editable screen from the screenshot/)).toBeTruthy()
    const imported = useProject.getState().project!.screens[0]!
    expect(imported.name).toBe('Imported screen')
    expect(imported.variantGroups).toHaveLength(0)
  })

  it('starts from a suggestion chip', async () => {
    render(<ChatPanel />)
    fireEvent.click(screen.getByRole('button', { name: '/help' }))
    expect(await screen.findByText(/Here’s what I can do/)).toBeTruthy()
  })
})
