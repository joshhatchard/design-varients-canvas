import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useProject } from '../../state/project-store'
import { DesignSystemCards } from './DesignSystemCards'
import { createCanvasDesignSystem } from './design-system-cards'

afterEach(() => {
  cleanup()
  useProject.getState().close()
})

describe('design systems on the canvas', () => {
  it('creates an alternative and opens its tokens', () => {
    useProject.getState().newProject('Demo')
    const current = useProject.getState().project!.designSystem
    createCanvasDesignSystem('midnight')
    createCanvasDesignSystem('midnight')

    const project = useProject.getState().project!
    expect(project.designSystem).toEqual(current)
    expect(project.designSystems?.map((d) => d.name)).toEqual(['Midnight', 'Midnight 2'])

    render(<DesignSystemCards />)
    expect(screen.getAllByTestId('design-system-card')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Open design system Midnight' }))
    expect(screen.getByRole('dialog').textContent).toContain('#0b0d12')
  })
})
