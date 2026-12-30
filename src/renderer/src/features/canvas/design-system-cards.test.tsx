import { migrateProject } from '@shared/persistence/schema'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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

  it('keeps alternatives through a save and load', () => {
    useProject.getState().newProject('Demo')
    expect(migrateProject(useProject.getState().project).designSystems).toBeUndefined()
    createCanvasDesignSystem('midnight')

    const saved = useProject.getState().project!
    const loaded = migrateProject(JSON.parse(JSON.stringify(saved)))
    expect(loaded.designSystems).toEqual(saved.designSystems)
  })

  it('deletes an alternative without reopening it on undo', () => {
    useProject.getState().newProject('Demo')
    createCanvasDesignSystem('midnight')

    render(<DesignSystemCards />)
    fireEvent.click(screen.getByRole('button', { name: 'Open design system Midnight' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(useProject.getState().project!.designSystems).toEqual([])

    act(() => useProject.getState().undo())
    expect(screen.getAllByTestId('design-system-card')).toHaveLength(2)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
