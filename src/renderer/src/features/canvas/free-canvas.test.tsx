import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { on } from '../../lib/event-bus'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { Canvas } from './Canvas'
import { useCanvas } from './canvas-store'

afterEach(cleanup)

Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 })
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 800 })

beforeEach(() => {
  useProject.getState().close()
  useUI.setState({ selectedScreenIds: [], selectedElement: null, tool: 'move' })
  useCanvas.setState({
    guides: [],
    marquee: null,
    frameDraft: null,
    insertMenuOpen: false,
    selectionBox: null,
    editingText: null,
    framePreset: 'desktop',
  })
  useProject.getState().newProject('Demo')
  useProject.getState().setViewport({ x: 0, y: 0, zoom: 1 })
})

const screens = () => useProject.getState().project!.screens

describe('free canvas', () => {
  it('draws a frame with the frame tool, with a live size preview', () => {
    render(<Canvas />)
    const canvas = screen.getByTestId('canvas')
    act(() => useUI.getState().setTool('frame'))
    expect(canvas.style.cursor).toBe('crosshair')
    fireEvent.pointerDown(canvas, { button: 0, clientX: 100, clientY: 50, pointerId: 1 })
    fireEvent.pointerMove(canvas, { clientX: 500, clientY: 350, pointerId: 1 })
    expect(screen.getByTestId('frame-draft').textContent).toBe('400 × 300')
    fireEvent.pointerUp(canvas, { pointerId: 1 })
    expect(screen.queryByTestId('frame-draft')).toBeNull()
    expect(screens()).toHaveLength(1)
    expect(screens()[0]).toMatchObject({
      name: 'Frame 1',
      frame: { x: 100, y: 50, width: 400, height: 300 },
    })
    expect(useUI.getState().tool).toBe('move')
    expect(useUI.getState().selectedScreenIds).toEqual([screens()[0]!.id])
  })

  it('a click with the frame tool makes a preset-sized frame there', () => {
    render(<Canvas />)
    const canvas = screen.getByTestId('canvas')
    act(() => {
      useCanvas.getState().setFramePreset('tablet')
      useUI.getState().setTool('frame')
    })
    fireEvent.pointerDown(canvas, { button: 0, clientX: 20, clientY: 30, pointerId: 1 })
    fireEvent.pointerUp(canvas, { pointerId: 1 })
    expect(screens()[0]).toMatchObject({
      device: 'tablet',
      frame: { x: 20, y: 30, width: 834, height: 1194 },
    })
  })

  it('draws a shape on the frame under the pointer, or in a new frame outside one', () => {
    useProject.getState().addScreen({
      name: 'Page',
      at: { x: 100, y: 100 },
      size: { width: 300, height: 300 },
      html: '<main data-dv-id="el_main01"></main>',
    })
    render(<Canvas />)
    const canvas = screen.getByTestId('canvas')
    const draw = (x1: number, y1: number, x2: number, y2: number) => {
      act(() => useUI.getState().setTool('rect'))
      fireEvent.pointerDown(canvas, { button: 0, clientX: x1, clientY: y1, pointerId: 1 })
      fireEvent.pointerMove(canvas, { clientX: x2, clientY: y2, pointerId: 1 })
      fireEvent.pointerUp(canvas, { pointerId: 1 })
    }
    const shape = (i: number) =>
      new DOMParser()
        .parseFromString(currentVariant(screens()[i])!.html, 'text/html')
        .querySelector<HTMLElement>('main > div')!
    draw(150, 160, 250, 200)
    expect(screens()).toHaveLength(1)
    expect(shape(0).style).toMatchObject({
      left: '50px',
      top: '60px',
      width: '100px',
      height: '40px',
    })
    expect(useUI.getState().tool).toBe('move')
    expect(useUI.getState().selectedElement?.elementId).toBe(shape(0).getAttribute('data-dv-id'))

    draw(500, 100, 600, 150)
    expect(screens()).toHaveLength(2)
    const { frame } = screens()[1]!
    expect(frame.x + parseFloat(shape(1).style.left)).toBe(500)
    expect(frame.y + parseFloat(shape(1).style.top)).toBe(100)
  })

  it('a blank frame invites you to describe it, and offers the selection toolbar', () => {
    const focus = vi.fn()
    const off = on('chat/focus-input', focus)
    render(<Canvas />)
    const canvas = screen.getByTestId('canvas')
    act(() => useUI.getState().setTool('frame'))
    fireEvent.pointerDown(canvas, { button: 0, clientX: 0, clientY: 100, pointerId: 1 })
    fireEvent.pointerMove(canvas, { clientX: 600, clientY: 500, pointerId: 1 })
    fireEvent.pointerUp(canvas, { pointerId: 1 })
    const id = screens()[0]!.id

    expect(screen.getByTestId('selection-toolbar')).toBeTruthy()
    fireEvent.click(screen.getByTestId('blank-frame-ask'))
    expect(focus).toHaveBeenCalled()
    expect(useUI.getState().rightPanel).toBe('chat')
    expect(useUI.getState().selectedScreenIds).toEqual([id])

    // "+" opens the block menu; picking a block adds it and selects it.
    fireEvent.click(screen.getByTestId('selection-insert'))
    fireEvent.click(screen.getByRole('option', { name: /Heading/ }))
    expect(useCanvas.getState().insertMenuOpen).toBe(false)
    const html = currentVariant(screens()[0])!.html
    expect(html).toContain('<h2')
    expect(useUI.getState().selectedElement?.screenId).toBe(id)
    expect(screen.queryByTestId('blank-frame-ask')).toBeNull()
    off()
  })

  it('the block menu filters as you type and inserts with Enter', () => {
    const id = useProject.getState().addScreen({
      name: 'Page',
      at: { x: 0, y: 100 },
      html: '<main data-dv-id="el_main01"><h1 data-dv-id="el_head01">Hi</h1></main>',
    })
    act(() => {
      useUI.getState().selectScreens([id])
      useCanvas.getState().setInsertMenu(true)
    })
    render(<Canvas />)
    const input = screen.getByLabelText('Filter blocks')
    fireEvent.change(input, { target: { value: 'butt' } })
    expect(screen.getAllByRole('option')).toHaveLength(1)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(currentVariant(screens()[0])!.html).toContain('<button')
  })

  it('keeps the toolbar off the frame’s name label and mode toggle', () => {
    const id = useProject.getState().addScreen({
      name: 'Page',
      at: { x: 0, y: 200 },
      html: '<main data-dv-id="el_main01"><h1 data-dv-id="el_head01">Hi</h1></main>',
    })
    const variantId = currentVariant(screens()[0])!.id
    act(() => {
      useUI.getState().selectElement({ screenId: id, variantId, elementId: 'el_head01' as never })
      // The heading sits right at the top of the frame (frame top is 200px on screen).
      useCanvas.getState().setSelectionBox({
        screenId: id,
        elementId: 'el_head01' as never,
        rect: { x: 10, y: 202, width: 100, height: 20 },
      })
    })
    render(<Canvas />)
    const top = parseFloat(screen.getByTestId('selection-toolbar').parentElement!.style.top)
    // Above the ~28px label band (and its 8px gap), not on it.
    expect(top + 32).toBeLessThanOrEqual(200 - 28)
  })

  it('hides the toolbar while text is edited', () => {
    const id = useProject.getState().addScreen({
      name: 'Page',
      at: { x: 0, y: 100 },
      html: '<main data-dv-id="el_main01"><h1 data-dv-id="el_head01">Hi</h1></main>',
    })
    act(() => useUI.getState().selectScreens([id]))
    render(<Canvas />)
    expect(screen.getByTestId('selection-toolbar')).toBeTruthy()
    act(() =>
      useCanvas.getState().setEditingText({ screenId: id, elementId: 'el_head01' as never }),
    )
    expect(screen.queryByTestId('selection-toolbar')).toBeNull()
  })

  it('shows rulers and minimap only on request', () => {
    const initial = useCanvas.getInitialState()
    expect(initial.showMinimap).toBe(false)
    expect(initial.showRulers).toBe(false)
    useCanvas.setState({ showMinimap: initial.showMinimap })
    useProject.getState().addScreen({ name: 'A' })
    render(<Canvas />)
    expect(screen.queryByTestId('minimap')).toBeNull()
  })
})
