import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScreenId } from '@shared/types'
import { isBlankPage } from '@shared/html/edit'
import { on } from '../../lib/event-bus'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useCanvas } from './canvas-store'
import {
  askAI,
  commitTextEdit,
  createFrame,
  createPresetFrame,
  deleteSelectedElement,
  duplicateSelectedElement,
  insertBlockAtSelection,
  moveElementTo,
  selectionScreenId,
} from './edit-actions'
import { frameFromDrag, nextFrameName } from './frame-tool'
import { perform } from './shortcut-actions'
import { resolveShortcut } from './shortcuts'

const PAGE =
  '<main data-dv-id="el_main01"><h1 data-dv-id="el_head01">Hello</h1><p data-dv-id="el_para01">Text</p></main>'

beforeEach(() => {
  useProject.getState().close()
  useProject.getState().newProject('Demo')
  useUI.setState({ selectedScreenIds: [], selectedElement: null, tool: 'move' })
  useCanvas.setState({
    insertMenuOpen: false,
    framePreset: 'desktop',
    editingText: null,
    copiedElement: null,
  })
})

const screens = () => useProject.getState().project!.screens
const html = (id: ScreenId) => currentVariant(screens().find((s) => s.id === id))!.html

function pageScreen(): ScreenId {
  return useProject.getState().addScreen({ name: 'Page', at: { x: 0, y: 0 }, html: PAGE })
}

function selectEl(screenId: ScreenId, elementId: string) {
  const v = currentVariant(screens().find((s) => s.id === screenId))!
  useUI.getState().selectElement({ screenId, variantId: v.id, elementId: elementId as never })
}

describe('frame tool geometry', () => {
  it('draws a rect from a drag in any direction, rounded', () => {
    expect(frameFromDrag({ x: 100.4, y: 50 }, { x: 20, y: 250.6 })).toEqual({
      x: 20,
      y: 50,
      width: 80,
      height: 201,
    })
  })

  it('treats a tiny drag as a click and squares with shift', () => {
    expect(frameFromDrag({ x: 0, y: 0 }, { x: 3, y: 5 })).toBeNull()
    expect(frameFromDrag({ x: 10, y: 10 }, { x: 110, y: 40 }, { square: true })).toEqual({
      x: 10,
      y: 10,
      width: 100,
      height: 100,
    })
  })

  it('numbers frames after the highest one', () => {
    expect(nextFrameName([])).toBe('Frame 1')
    expect(nextFrameName(['Frame 1', 'Home', 'Frame 4'])).toBe('Frame 5')
  })
})

describe('creating frames', () => {
  it('creates a selected blank screen of the drawn size in one undo step', () => {
    useUI.getState().setTool('frame')
    const id = createFrame({ x: 40, y: 60 }, { width: 600, height: 400 })!
    const s = screens().find((x) => x.id === id)!
    expect(s.name).toBe('Frame 1')
    expect(s.frame).toEqual({ x: 40, y: 60, width: 600, height: 400 })
    expect(s.device).toBe('custom')
    const v = currentVariant(s)!
    expect(v.status).toBe('ready')
    expect(isBlankPage(v.html)).toBe(true)
    expect(v.html).toContain('data-dv-id="el_')
    expect(useUI.getState().selectedScreenIds).toEqual([id])
    expect(useUI.getState().tool).toBe('move')
    useProject.getState().undo()
    expect(screens()).toHaveLength(0)
  })

  it('a click uses the chosen preset; a preset button adds one in view', () => {
    const focus = vi.fn()
    const off = on('canvas/focus-screen', focus)
    const a = createFrame({ x: 0, y: 0 })!
    expect(screens().find((s) => s.id === a)!.frame).toMatchObject({ width: 1440, height: 1024 })
    expect(screens().find((s) => s.id === a)!.device).toBe('desktop')
    const b = createPresetFrame('mobile')!
    const sb = screens().find((s) => s.id === b)!
    expect(sb).toMatchObject({ name: 'Frame 2', device: 'mobile' })
    expect(sb.frame.width).toBe(390)
    expect(useCanvas.getState().framePreset).toBe('mobile')
    expect(focus).toHaveBeenCalledWith({ type: 'canvas/focus-screen', screenId: b })
    off()
  })
})

describe('editing by hand', () => {
  it('commits an inline text edit as a new version, keeping ids and the selection', () => {
    const id = pageScreen()
    selectEl(id, 'el_head01')
    const before = html(id)
    expect(commitTextEdit(id, 'el_head01' as never, 'Welcome back')).toBe(true)
    expect(html(id)).toContain('>Welcome back</h1>')
    expect(listIds(html(id))).toEqual(listIds(before))
    const v = currentVariant(screens()[0])!
    expect(v.source).toMatchObject({ kind: 'manual' })
    expect(useUI.getState().selectedElement).toMatchObject({
      elementId: 'el_head01',
      variantId: v.id,
    })
    useProject.getState().undo()
    expect(html(id)).toBe(before)
    // No-op edits don't add a version.
    expect(commitTextEdit(id, 'el_head01' as never, 'Hello')).toBe(false)
  })

  it('deletes the selected element (not the root) and selects the screen', () => {
    const id = pageScreen()
    selectEl(id, 'el_para01')
    expect(perform({ type: 'delete' })).toBe(true)
    expect(html(id)).not.toContain('el_para01')
    expect(useUI.getState().selectedElement).toBeNull()
    expect(useUI.getState().selectedScreenIds).toEqual([id])
    expect(screens()).toHaveLength(1)
    selectEl(id, 'el_main01')
    expect(deleteSelectedElement()).toBe(false)
    useProject.getState().undo()
    expect(html(id)).toContain('el_para01')
  })

  it('duplicates the selected element with Cmd/Ctrl+D and selects the copy', () => {
    const id = pageScreen()
    selectEl(id, 'el_head01')
    expect(perform({ type: 'duplicate' })).toBe(true)
    const copy = useUI.getState().selectedElement!.elementId
    expect(copy).not.toBe('el_head01')
    expect(html(id).match(/<h1/g)).toHaveLength(2)
    expect(screens()).toHaveLength(1)
    selectEl(id, 'el_main01')
    expect(duplicateSelectedElement()).toBe(false)
  })

  it('copies and pastes the selected element, also into another screen', () => {
    const id = pageScreen()
    selectEl(id, 'el_head01')
    expect(perform({ type: 'paste' })).toBe(false)
    expect(perform({ type: 'copy' })).toBe(true)
    const before = html(id)
    expect(perform({ type: 'paste' })).toBe(true)
    const copy = useUI.getState().selectedElement!.elementId
    expect(listIds(html(id))).toEqual(['el_main01', 'el_head01', copy, 'el_para01'])
    const pasted = html(id)
    useProject.getState().undo()
    expect(html(id)).toBe(before)
    useProject.getState().redo()
    expect(html(id)).toBe(pasted)

    const other = createFrame({ x: 3000, y: 0 })!
    expect(perform({ type: 'paste' })).toBe(true)
    expect(html(other)).toContain('>Hello</h1>')
    expect(html(other)).not.toContain('el_head01')
    expect(useUI.getState().selectedElement).toMatchObject({ screenId: other })

    selectEl(id, 'el_main01')
    expect(perform({ type: 'copy' })).toBe(false)
  })

  it('moves an element in one undo step, keeping its id and the selection', () => {
    const id = pageScreen()
    selectEl(id, 'el_head01')
    const before = html(id)
    expect(moveElementTo(id, 'el_head01', 'el_para01', 'after')).toBe(true)
    expect(listIds(html(id))).toEqual(['el_main01', 'el_para01', 'el_head01'])
    expect(useUI.getState().selectedElement!.elementId).toBe('el_head01')
    // Dropped where it already is: no new version.
    expect(moveElementTo(id, 'el_head01', 'el_para01', 'after')).toBe(false)
    useProject.getState().undo()
    expect(html(id)).toBe(before)
  })

  it('inserts a block after the selected element, or at the end of a selected page', () => {
    const id = pageScreen()
    selectEl(id, 'el_head01')
    expect(insertBlockAtSelection('button')).toBe(true)
    const newId = useUI.getState().selectedElement!.elementId
    const doc = new DOMParser().parseFromString(html(id), 'text/html')
    expect(doc.querySelector('main')!.children[1]!.getAttribute('data-dv-id')).toBe(newId)

    useUI.getState().selectScreens([id])
    expect(insertBlockAtSelection('heading')).toBe(true)
    const last = new DOMParser()
      .parseFromString(html(id), 'text/html')
      .querySelector('main')!.lastElementChild!
    expect(last.tagName).toBe('H2')
    expect(useUI.getState().selectedElement!.elementId).toBe(last.getAttribute('data-dv-id'))
  })

  it('needs an editable screen: nothing selected or no ready version does nothing', () => {
    expect(insertBlockAtSelection('heading')).toBe(false)
    const empty = useProject.getState().addScreen({ name: 'Empty' })
    useUI.getState().selectScreens([empty])
    expect(insertBlockAtSelection('heading')).toBe(false)
  })
})

describe('shortcuts and the selection toolbar', () => {
  const k = (key: string, extra: Partial<KeyboardEvent> = {}) => ({
    key,
    code: '',
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...extra,
  })

  it('F picks the frame tool, Escape puts Move back', () => {
    expect(resolveShortcut(k('f'))).toEqual({ type: 'frame-tool' })
    perform({ type: 'frame-tool' })
    expect(useUI.getState().tool).toBe('frame')
    perform({ type: 'escape' })
    expect(useUI.getState().tool).toBe('move')
  })

  it('/ opens the block menu only with a selection; Escape closes it first', () => {
    expect(resolveShortcut(k('/'))).toEqual({ type: 'insert' })
    expect(perform({ type: 'insert' })).toBe(false)
    const id = pageScreen()
    useUI.getState().selectScreens([id])
    expect(selectionScreenId()).toBe(id)
    expect(perform({ type: 'insert' })).toBe(true)
    expect(useCanvas.getState().insertMenuOpen).toBe(true)
    perform({ type: 'escape' })
    expect(useCanvas.getState().insertMenuOpen).toBe(false)
    expect(useUI.getState().selectedScreenIds).toEqual([id])
  })

  it('Ask AI opens the chat and focuses its input', () => {
    const focus = vi.fn()
    const off = on('chat/focus-input', focus)
    useUI.getState().setRightPanel('design')
    askAI()
    expect(useUI.getState().rightPanel).toBe('chat')
    expect(focus).toHaveBeenCalled()
    off()
  })
})

function listIds(h: string): string[] {
  return Array.from(
    new DOMParser().parseFromString(h, 'text/html').querySelectorAll('[data-dv-id]'),
  ).map((e) => e.getAttribute('data-dv-id')!)
}
