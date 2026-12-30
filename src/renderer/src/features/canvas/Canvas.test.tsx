import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ToolPill } from '../../app/ToolPill'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { Canvas } from './Canvas'
import { useCanvas } from './canvas-store'
import { clearSnapshots, setSnapshot } from '../screens/snapshot-cache'
import { createCanvasDesignSystem } from './design-system-cards'
import { canvasToScreen } from './viewport'

afterEach(cleanup)

// happy-dom has no layout; give the canvas a size so the minimap renders.
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 })
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 800 })

beforeEach(() => {
  useProject.getState().close()
  useUI.getState().selectScreens([])
  useCanvas.setState({ guides: [], marquee: null, showMinimap: true, showRulers: false })
})

function setup() {
  const st = useProject.getState()
  st.newProject('Demo')
  const a = st.addScreen({ name: 'Landing', device: 'mobile', at: { x: 0, y: 0 } })
  const b = st.addScreen({ name: 'Pricing', device: 'mobile', at: { x: 600, y: 0 } })
  st.setViewport({ x: 0, y: 0, zoom: 1 })
  render(<Canvas />)
  return { a, b, canvas: screen.getByTestId('canvas') }
}

describe('Canvas', () => {
  it('marquee-selects the screens it touches and clears on empty click', () => {
    const { a, b, canvas } = setup()
    fireEvent.pointerDown(canvas, { button: 0, clientX: 10, clientY: 10, pointerId: 1 })
    fireEvent.pointerMove(canvas, { clientX: 300, clientY: 300, pointerId: 1 })
    expect(useUI.getState().selectedScreenIds).toEqual([a])
    expect(screen.getByTestId('marquee')).toBeTruthy()
    fireEvent.pointerMove(canvas, { clientX: 700, clientY: 300, pointerId: 1 })
    expect(useUI.getState().selectedScreenIds).toEqual([a, b])
    fireEvent.pointerUp(canvas, { pointerId: 1 })
    expect(screen.queryByTestId('marquee')).toBeNull()
    expect(screen.getByTestId('selection-bounds')).toBeTruthy()

    fireEvent.pointerDown(canvas, { button: 0, clientX: 5, clientY: 5, pointerId: 2 })
    fireEvent.pointerUp(canvas, { pointerId: 2 })
    expect(useUI.getState().selectedScreenIds).toEqual([])
  })

  it('shift-marquee adds to the selection', () => {
    const { a, b, canvas } = setup()
    act(() => useUI.getState().selectScreens([b]))
    fireEvent.pointerDown(canvas, {
      button: 0,
      clientX: 10,
      clientY: 10,
      shiftKey: true,
      pointerId: 1,
    })
    fireEvent.pointerMove(canvas, { clientX: 100, clientY: 100, pointerId: 1 })
    fireEvent.pointerUp(canvas, { pointerId: 1 })
    expect(useUI.getState().selectedScreenIds).toEqual([b, a])
  })

  it('drags every selected screen by its label', () => {
    const { a, b } = setup()
    act(() => useUI.getState().selectScreens([a, b]))
    const label = screen.getByText('Landing')
    fireEvent.pointerDown(label, { button: 0, clientX: 0, clientY: 0, pointerId: 1 })
    fireEvent.pointerMove(label, { clientX: 37, clientY: 211, pointerId: 1, metaKey: true })
    fireEvent.pointerUp(label, { pointerId: 1 })
    const frames = useProject.getState().project!.screens.map((s) => s.frame)
    expect(frames[0]).toMatchObject({ x: 37, y: 211 })
    expect(frames[1]).toMatchObject({ x: 637, y: 211 })
    expect(useUI.getState().selectedScreenIds).toEqual([a, b])
  })

  it('shift-click on a label toggles it in the selection', () => {
    const { a, b } = setup()
    act(() => useUI.getState().selectScreens([a]))
    fireEvent.pointerDown(screen.getByText('Pricing'), { button: 0, shiftKey: true })
    expect(useUI.getState().selectedScreenIds).toEqual([a, b])
    fireEvent.pointerDown(screen.getByText('Landing'), { button: 0, shiftKey: true })
    expect(useUI.getState().selectedScreenIds).toEqual([b])
  })

  it('zoom menu zooms and toggles the minimap', () => {
    setup()
    expect(screen.getByTestId('minimap')).toBeTruthy()
    fireEvent.click(screen.getByTestId('zoom-menu-button'))
    fireEvent.click(screen.getByRole('menuitem', { name: /Zoom to 200%/ }))
    expect(useProject.getState().project!.viewport.zoom).toBe(2)
    fireEvent.click(screen.getByTestId('zoom-menu-button'))
    fireEvent.click(screen.getByRole('menuitem', { name: /Zoom in/ }))
    expect(useProject.getState().project!.viewport.zoom).toBe(3)
    fireEvent.click(screen.getByTestId('zoom-menu-button'))
    fireEvent.click(screen.getByRole('menuitem', { name: /Hide minimap/ }))
    expect(screen.queryByTestId('minimap')).toBeNull()
  })

  it('brings a new design system from the tool pill into the panned canvas', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    st.addNote({ kind: 'sticky', x: -1800, y: 0, text: 'Review' })
    render(
      <>
        <Canvas />
        <ToolPill />
      </>,
    )
    const startingViewport = useProject.getState().project!.viewport
    fireEvent.wheel(screen.getByTestId('canvas'), { deltaX: 1500, deltaY: 1000 })
    expect(useProject.getState().project!.viewport).not.toEqual(startingViewport)
    expect(screen.getByRole('button', { name: 'Show design system' })).toBeTruthy()

    fireEvent.pointerDown(screen.getByRole('button', { name: 'New design system' }), {
      button: 0,
    })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Midnight' }))

    const card = screen.getByRole('button', { name: 'Open design system Midnight' })
    const viewport = useProject.getState().project!.viewport
    const x = parseFloat(card.style.left)
    const y = parseFloat(card.style.top)
    const topLeft = canvasToScreen(viewport, x, y)
    const bottomRight = canvasToScreen(
      viewport,
      x + parseFloat(card.style.width),
      y + parseFloat(card.style.height),
    )
    expect(topLeft.x).toBeGreaterThan(0)
    expect(topLeft.y).toBeGreaterThan(0)
    expect(bottomRight.x).toBeLessThan(1000)
    expect(bottomRight.y).toBeLessThan(800)
  })

  it.each(['screen', 'sticky', 'comment'] as const)(
    'places design system cards clear of a %s',
    (kind) => {
      const st = useProject.getState()
      st.newProject('Demo')
      const at = { x: -440, y: 0 }
      if (kind === 'screen') st.addScreen({ name: 'Landing', device: 'mobile', at })
      else st.addNote({ kind, ...at, text: 'Review' })
      render(<Canvas />)

      const card = screen.getByTestId('design-system-card')
      expect(parseFloat(card.style.left) + parseFloat(card.style.width)).toBeLessThan(at.x)
    },
  )

  it.each([false, true])(
    'fits design system cards from the context menu (screens: %s)',
    (hasScreens) => {
      const st = useProject.getState()
      st.newProject('Demo')
      createCanvasDesignSystem('midnight')
      if (hasScreens) st.addScreen({ name: 'Landing', device: 'mobile', at: { x: 1000, y: 0 } })
      st.setViewport({ x: 1000, y: 0, zoom: 1 })
      render(<Canvas />)
      fireEvent.contextMenu(screen.getByTestId('canvas'))
      fireEvent.click(screen.getByRole('menuitem', { name: /Zoom to fit/ }))

      const project = useProject.getState().project!
      for (const card of screen.getAllByTestId('design-system-card')) {
        const x = parseFloat(card.style.left)
        const y = parseFloat(card.style.top)
        const topLeft = canvasToScreen(project.viewport, x, y)
        const bottomRight = canvasToScreen(
          project.viewport,
          x + parseFloat(card.style.width),
          y + parseFloat(card.style.height),
        )
        expect(topLeft.x).toBeGreaterThan(0)
        expect(topLeft.y).toBeGreaterThan(0)
        expect(bottomRight.x).toBeLessThan(1000)
        expect(bottomRight.y).toBeLessThan(800)
      }
      if (hasScreens) {
        const { x, y, width, height } = project.screens[0]!.frame
        const bottomRight = canvasToScreen(project.viewport, x + width, y + height)
        expect(bottomRight.x).toBeLessThan(1000)
        expect(bottomRight.y).toBeLessThan(800)
      }
    },
  )

  it('can reveal the current system from a saved view that excludes it', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    const viewport = { x: 1000, y: 0, zoom: 1 }
    st.setViewport(viewport)
    render(<Canvas />)
    expect(useProject.getState().project!.viewport).toEqual(viewport)
    fireEvent.click(screen.getByRole('button', { name: 'Show design system' }))
    expect(screen.queryByRole('button', { name: 'Show design system' })).toBeNull()
  })
})

describe('Canvas resize, rulers and culling', () => {
  it('resizes the selected screen from a handle and names the device', () => {
    const { a } = setup()
    act(() => useUI.getState().selectScreens([a]))
    const h = screen.getByTestId('resize-e')
    fireEvent.pointerDown(h, { button: 0, clientX: 0, clientY: 0, pointerId: 1 })
    fireEvent.pointerMove(h, { clientX: 50, clientY: 0, pointerId: 1, metaKey: true })
    fireEvent.pointerUp(h, { pointerId: 1 })
    const s = useProject.getState().project!.screens[0]!
    expect(s.frame).toMatchObject({ x: 0, y: 0, width: 440, height: 844 })
    expect(s.device).toBe('custom')
    expect(useUI.getState().selectedScreenIds).toEqual([a])
  })

  it('shows handles only for a single selection', () => {
    const { a, b } = setup()
    expect(screen.queryByTestId('resize-e')).toBeNull()
    act(() => useUI.getState().selectScreens([a, b]))
    expect(screen.queryByTestId('resize-e')).toBeNull()
  })

  it('toggles rulers from the zoom menu', () => {
    setup()
    expect(screen.queryByTestId('rulers')).toBeNull()
    fireEvent.click(screen.getByTestId('zoom-menu-button'))
    fireEvent.click(screen.getByRole('menuitem', { name: /Show rulers/ }))
    expect(screen.getByTestId('rulers')).toBeTruthy()
  })

  it('replaces far off-screen frames with a placeholder', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    const near = st.addScreen({ name: 'Near', device: 'mobile', at: { x: 0, y: 0 } })
    const far = st.addScreen({ name: 'Far', device: 'mobile', at: { x: 20000, y: 0 } })
    for (const id of [near, far])
      st.commitVariant(id, {
        label: 'V',
        html: '<main data-dv-id="el_main01"></main>',
        source: { kind: 'import' },
      })
    st.setViewport({ x: 0, y: 0, zoom: 1 })
    render(<Canvas />)
    expect(screen.getAllByTestId('screen-placeholder')).toHaveLength(1)
    act(() => useUI.getState().selectScreens([far]))
    expect(screen.queryByTestId('screen-placeholder')).toBeNull()
  })
})

describe('Canvas culled frames', () => {
  it('shows the last static copy of a culled frame, white before it was ever live', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    const far = st.addScreen({ name: 'Far', device: 'mobile', at: { x: 20000, y: 0 } })
    const v = st.commitVariant(far, {
      label: 'V',
      html: '<main data-dv-id="el_main01"></main>',
      source: { kind: 'import' },
    })
    st.setViewport({ x: 0, y: 0, zoom: 1 })
    render(<Canvas />)
    expect(screen.getByTestId('dv-snapshot-fallback')).toBeTruthy()
    cleanup()
    clearSnapshots()
    setSnapshot(`${far}:${v}`, {
      html: '<main data-dv-id="el_main01">Hello</main>',
      css: '',
      fontsUrl: null,
      width: 390,
      height: 844,
      scrollY: 0,
      contentHeight: 844,
      takenAt: Date.now(),
    })
    render(<Canvas />)
    expect(screen.getByTestId('dv-snapshot')).toBeTruthy()
    expect(screen.queryByTestId('dv-snapshot-fallback')).toBeNull()
    clearSnapshots()
  })
})

describe('Canvas store integration', () => {
  it('undoes a whole multi-screen drag in one step', () => {
    const { a, b } = setup()
    act(() => useUI.getState().selectScreens([a, b]))
    const label = screen.getByText('Landing')
    fireEvent.pointerDown(label, { button: 0, clientX: 0, clientY: 0, pointerId: 1 })
    for (const x of [10, 20, 30, 40])
      fireEvent.pointerMove(label, { clientX: x, clientY: 5, pointerId: 1, metaKey: true })
    fireEvent.pointerUp(label, { pointerId: 1 })
    expect(useProject.getState().project!.screens.map((s) => s.frame.x)).toEqual([40, 640])
    act(() => useProject.getState().undo())
    expect(useProject.getState().project!.screens.map((s) => s.frame.x)).toEqual([0, 600])
  })

  it('shows a device toggle beside each screen name', () => {
    setup()
    const toggles = screen.getAllByRole('radiogroup', { name: 'Frame size' })
    expect(toggles).toHaveLength(2)
    fireEvent.click(screen.getAllByRole('radio', { name: 'Desktop frame' })[0]!)
    expect(useProject.getState().project!.screens[0]!.device).not.toBe('mobile')
  })
})
