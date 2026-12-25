import { act, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useSaveStatus } from '../platform/autosave'
import { SaveIndicator } from './SaveIndicator'

describe('SaveIndicator', () => {
  it('shows saving, saved and error states', () => {
    render(<SaveIndicator />)
    expect(screen.queryByTestId('save-indicator')).toBeNull()
    act(() => useSaveStatus.setState({ state: 'saving' }, true))
    expect(screen.getByText('Saving…')).toBeInTheDocument()
    act(() => useSaveStatus.setState({ state: 'saved', lastSavedAt: Date.now() }, true))
    expect(screen.getByText('Saved')).toBeInTheDocument()
    act(() => useSaveStatus.setState({ state: 'error', error: 'disk full' }, true))
    expect(screen.getByText('Couldn’t save')).toHaveAttribute('title', 'disk full')
  })
})
