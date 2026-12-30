import { migrateProject } from '@shared/persistence/schema'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useShortcuts } from '../../app/useShortcuts'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { DesignSystemCards, NewDesignSystemMenu } from './DesignSystemCards'
import { createCanvasDesignSystem } from './design-system-cards'

afterEach(() => {
  cleanup()
  useProject.getState().close()
  useUI.getState().goHome()
})

describe('design systems on the canvas', () => {
  it('copies the current system from the new design system menu', () => {
    useProject.getState().newProject('Demo')
    const current = useProject.getState().project!.designSystem
    render(
      <>
        <NewDesignSystemMenu />
        <DesignSystemCards />
      </>,
    )
    fireEvent.pointerDown(screen.getByRole('button', { name: 'New design system' }), {
      button: 0,
    })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy of current' }))
    const [copy] = useProject.getState().project!.designSystems!
    expect(copy).toMatchObject({ name: `${current.name} copy`, tokens: current.tokens })
    expect(copy!.id).not.toBe(current.id)
    expect(screen.getByRole('button', { name: `Open design system ${copy!.name}` })).toBeTruthy()
  })

  it('keeps the canvas selection and screens safe while tokens are open', () => {
    const project = useProject.getState()
    project.newProject('Demo')
    const id = project.addScreen({ name: 'Landing', device: 'mobile' })
    useUI.getState().goProject()
    useUI.getState().selectScreens([id])
    createCanvasDesignSystem('midnight')

    function CardsWithShortcuts() {
      useShortcuts()
      return <DesignSystemCards />
    }
    render(<CardsWithShortcuts />)
    fireEvent.click(screen.getByRole('button', { name: 'Open design system Midnight' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Delete' })
    fireEvent.keyDown(window, { key: 'Backspace' })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useUI.getState().selectedScreenIds).toEqual([id])
    expect(useProject.getState().project!.screens.map((s) => s.id)).toEqual([id])
    fireEvent.keyDown(window, { key: 'Delete' })
    expect(useProject.getState().project!.screens).toHaveLength(0)
  })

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
