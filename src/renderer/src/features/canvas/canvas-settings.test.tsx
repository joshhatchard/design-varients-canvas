import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { Canvas } from './Canvas'

const original = useSettings.getState().settings

function setCanvas(patch: Partial<typeof original.canvas>) {
  const s = useSettings.getState().settings
  act(() => useSettings.setState({ settings: { ...s, canvas: { ...s.canvas, ...patch } } }))
}

afterEach(() => {
  cleanup()
  useSettings.setState({ settings: original })
})
beforeEach(() => {
  useProject.getState().close()
  useUI.getState().selectScreens([])
  const st = useProject.getState()
  st.newProject('Demo')
  st.addScreen({ name: 'Landing', device: 'mobile', at: { x: 0, y: 0 } })
  st.setViewport({ x: 0, y: 0, zoom: 1 })
})

describe('canvas settings', () => {
  it('draws dots, a grid or nothing behind the frames', () => {
    setCanvas({ background: 'dots' })
    render(<Canvas />)
    expect(screen.getByTestId('canvas-bg-dots')).toBeTruthy()
    setCanvas({ background: 'grid' })
    expect(screen.getByTestId('canvas-bg-grid')).toBeTruthy()
    setCanvas({ background: 'none' })
    expect(screen.queryByTestId(/canvas-bg-/)).toBeNull()
  })

  it('falls back to showGrid when no background is set', () => {
    setCanvas({ background: undefined, showGrid: false })
    render(<Canvas />)
    expect(screen.queryByTestId(/canvas-bg-/)).toBeNull()
  })

  it('hides frame names but keeps the selected chip and the drag handle', () => {
    setCanvas({ showFrameLabels: false })
    render(<Canvas />)
    const id = useProject.getState().project!.screens[0]!.id
    const label = screen.getByTestId(`screen-label-${id}`)
    expect(label.className).toContain('text-transparent')
    act(() => useUI.getState().selectScreens([id]))
    expect(screen.getByTestId(`screen-label-${id}`).className).toContain('bg-select')
    setCanvas({ showFrameLabels: true })
    act(() => useUI.getState().selectScreens([]))
    expect(screen.getByTestId(`screen-label-${id}`).className).toContain('text-ink-2')
  })
})
