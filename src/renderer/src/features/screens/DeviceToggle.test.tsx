import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DeviceToggle } from './DeviceToggle'

afterEach(cleanup)

describe('DeviceToggle', () => {
  it('shows the current device and switches on click', () => {
    const onChange = vi.fn()
    render(<DeviceToggle device="desktop" onChange={onChange} />)
    expect(screen.getByRole('radio', { name: 'Desktop frame' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Mobile frame' }))
    expect(onChange).toHaveBeenCalledWith('mobile')
  })

  it('does nothing when the active option is clicked again', () => {
    const onChange = vi.fn()
    render(<DeviceToggle device="mobile" onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Mobile frame' }))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('treats laptop, tablet and custom frames as the wide option', () => {
    render(<DeviceToggle device="tablet" onChange={() => {}} />)
    expect(screen.getByRole('radio', { name: 'Desktop frame' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it('keeps its on-screen size at any zoom', () => {
    render(<DeviceToggle device="desktop" onChange={() => {}} zoom={0.5} />)
    expect(screen.getByRole('radio', { name: 'Mobile frame' })).toHaveStyle({ width: '40px' })
  })
})
