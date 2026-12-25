import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { InterviewDialog } from './InterviewDialog'

vi.mock('../../state/ai-runner', async () => {
  const { mockRunner } = await import('./testing')
  return { runAI: mockRunner() }
})
const generateDesignSystemVariants = vi.fn()
vi.mock('../../state/generation', () => ({
  generateDesignSystemVariants: (...a: unknown[]) => generateDesignSystemVariants(...a),
}))

afterEach(cleanup)
beforeEach(() => {
  generateDesignSystemVariants.mockReset()
  useProject.getState().newProject('Untitled')
  useUI.getState().setInterviewOpen(false)
})

describe('InterviewDialog', () => {
  it('asks, reviews the brief, then saves it and asks for design system options', async () => {
    render(<InterviewDialog />)
    act(() => useUI.getState().setInterviewOpen(true))

    const name = await screen.findByLabelText('What is the product called?')
    fireEvent.change(name, { target: { value: 'Northwind' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Bold' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await screen.findByText('Here’s what I understood')
    const productName = screen.getByLabelText('Product name') as HTMLInputElement
    expect(productName.value).toBe('Mock')
    fireEvent.change(productName, { target: { value: 'Northwind' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create design system options' }))

    const p = useProject.getState().project!
    expect(p.onboarded).toBe(true)
    expect(p.name).toBe('Northwind')
    expect(p.designSystem.brief.personality).toEqual(['clean'])
    expect(p.designSystem.brief.answers['How should it feel?']).toBe('Bold')
    expect(generateDesignSystemVariants).toHaveBeenCalledOnce()
    expect(useUI.getState().interviewOpen).toBe(false)
  })

  it('goes back to the previous question with the answer kept', async () => {
    render(<InterviewDialog />)
    act(() => useUI.getState().setInterviewOpen(true))
    const name = await screen.findByLabelText('What is the product called?')
    fireEvent.change(name, { target: { value: 'Northwind' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await screen.findByRole('checkbox', { name: 'Bold' })
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await waitFor(() =>
      expect((screen.getByLabelText('What is the product called?') as HTMLInputElement).value).toBe(
        'Northwind',
      ),
    )
  })

  it('skip for now marks the project onboarded without a brief', async () => {
    render(<InterviewDialog />)
    act(() => useUI.getState().setInterviewOpen(true))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    expect(useProject.getState().project!.onboarded).toBe(true)
    expect(generateDesignSystemVariants).not.toHaveBeenCalled()
  })
})
