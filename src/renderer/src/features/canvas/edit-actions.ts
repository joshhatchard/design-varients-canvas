import {
  DEVICE_SIZES,
  MICROFLOW_SIZE,
  isMicroflow,
  type DevicePreset,
  type ElementId,
  type FrameRect,
  type ScreenId,
  type VariantId,
} from '@shared/types'
import {
  BLOCKS,
  blankPageHtml,
  duplicateElement,
  insertBlock,
  insertDrawn,
  moveElement,
  pasteElement,
  placeElement,
  removeElement,
  resizeElement,
  rootElementIds,
  setElementContent,
  type BlockKind,
  type DrawnKind,
  type MovePlace,
  type ResizedBox,
} from '@shared/html/edit'
import { emit } from '../../lib/event-bus'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { deviceForSize } from '../screens/device'
import { screenDisplayHeight } from '../screens/frame-heights'
import { sendToFrame } from '../screens/frame-registry'
import { getMicroflowTemplate } from '@shared/microflows/templates'
import { getElementHtml, normalizeScreenHtml } from '@shared/html/element-ids'
import { useCanvas } from './canvas-store'
import { nextFrameName, nextMicroflowName } from './frame-tool'

/**
 * Direct manipulation on the canvas: new frames, drawn shapes and text, inline
 * text edits, delete, duplicate, copy, paste, move and quick insert. Each edit is one new current version of the
 * screen (a 'manual' variant via commitVariant), so it is one undo step and
 * shows in the screen's history like an AI edit. Element ids are kept (see
 * shared/html/edit.ts), so the selection follows the edited element.
 */

/** The canvas keeps one iframe per screen, so switching versions morphs instead of reloading. */
export const canvasFrameId = (screenId: ScreenId) => `${screenId}:canvas`

/** The screen and its current version, if it can be edited by hand right now. */
function editable(screenId: ScreenId) {
  const screen = useProject.getState().project?.screens.find((s) => s.id === screenId)
  const variant = currentVariant(screen)
  if (!screen || !variant || variant.status !== 'ready') return null
  return { screen, variant }
}

function commit(screenId: ScreenId, html: string, label: string) {
  const ed = editable(screenId)
  if (!ed) return null
  return useProject.getState().commitVariant(screenId, {
    label,
    html,
    source: { kind: 'manual', parentVariantId: ed.variant.id },
  })
}

function selectNew(screenId: ScreenId, variantId: VariantId, elementId: ElementId) {
  useUI.getState().selectElement({ screenId, variantId, elementId })
}

/** The screen the selection is on: the selected element's, else the one selected screen. */
export function selectionScreenId(): ScreenId | null {
  const ui = useUI.getState()
  if (ui.selectedElement) return ui.selectedElement.screenId
  return ui.selectedScreenIds.length === 1 ? ui.selectedScreenIds[0]! : null
}

/** A new frame with a blank page, selected; the frame tool hands back to Move. */
export function createFrame(
  at?: { x: number; y: number },
  size?: { width: number; height: number },
  html = blankPageHtml(),
): ScreenId | null {
  const store = useProject.getState()
  if (!store.project) return null
  const sz = size ?? DEVICE_SIZES[useCanvas.getState().framePreset]
  const id = store.addScreen({
    name: nextFrameName(store.project.screens.map((s) => s.name)),
    device: deviceForSize(sz.width, sz.height),
    at,
    size: { width: sz.width, height: sz.height },
    html,
  })
  const ui = useUI.getState()
  ui.selectScreens([id])
  ui.setTool('move')
  return id
}

/** A preset picked in the frame tool's menu: a frame of that size beside the others, in view. */
export function createPresetFrame(preset: Exclude<DevicePreset, 'laptop'>): ScreenId | null {
  useCanvas.getState().setFramePreset(preset)
  const id = createFrame(undefined, DEVICE_SIZES[preset])
  if (id) emit({ type: 'canvas/focus-screen', screenId: id })
  return id
}

/**
 * A new microflow frame (480x360): a starter template's interaction, or a
 * blank one to describe. Placed beside the others (or at `at`), selected,
 * in view and in play mode; the frame tool hands back to Move.
 */
export function createMicroflow(
  templateId?: string | null,
  at?: { x: number; y: number },
): ScreenId | null {
  const store = useProject.getState()
  if (!store.project) return null
  const template = templateId ? getMicroflowTemplate(templateId) : undefined
  const names = store.project.screens.map((s) => s.name)
  const id = store.addScreen({
    name: template && !names.includes(template.name) ? template.name : nextMicroflowName(names),
    kind: 'microflow',
    device: 'custom',
    at,
    size: { ...MICROFLOW_SIZE },
    html: template ? normalizeScreenHtml(template.html) : blankPageHtml(),
    ...(template ? { script: template.script } : {}),
  })
  const ui = useUI.getState()
  ui.selectScreens([id])
  ui.setTool('move')
  useCanvas.getState().setFlowEditing(id, false)
  emit({ type: 'canvas/focus-screen', screenId: id })
  return id
}

/** Side of the shape a click (no drag) makes. */
const CLICK_SHAPE = 100
/** Room for text placed by a click outside every frame, in the frame made for it. */
const CLICK_TEXT = { width: 240, height: 24 }
/** Space around a shape or text drawn outside every frame, in the frame made for it. */
const LOOSE_PAD = 40

/**
 * Add a shape or text where it was drawn (canvas space; `drawn` is null for a
 * click) and select it. It goes on the page of the frame under `at`; outside
 * every frame it gets a small new frame of its own. Text opens for typing.
 */
export function drawElement(
  kind: DrawnKind,
  at: { x: number; y: number },
  drawn: FrameRect | null,
): boolean {
  const screens = useProject.getState().project?.screens
  if (!screens) return false
  useUI.getState().setTool('move')
  const x = drawn?.x ?? Math.round(at.x)
  const y = drawn?.y ?? Math.round(at.y)
  const clickSide = kind === 'text' ? undefined : CLICK_SHAPE
  const width = drawn?.width ?? clickSide
  const height = drawn?.height ?? clickSide
  const done = (screenId: ScreenId, variantId: VariantId, elementId: ElementId) => {
    selectNew(screenId, variantId, elementId)
    if (kind === 'text') useCanvas.getState().setPendingText({ screenId, elementId })
    return true
  }

  // Later screens are on top.
  const screen = [...screens].reverse().find((s) => {
    const dx = at.x - s.frame.x
    const dy = at.y - s.frame.y
    return dx >= 0 && dx < s.frame.width && dy >= 0 && dy < screenDisplayHeight(s)
  })
  if (!screen) {
    const res = insertDrawn(blankPageHtml(), kind, { x: LOOSE_PAD, y: LOOSE_PAD, width, height })
    const id = createFrame(
      { x: x - LOOSE_PAD, y: y - LOOSE_PAD },
      {
        width: (width ?? CLICK_TEXT.width) + LOOSE_PAD * 2,
        height: (height ?? CLICK_TEXT.height) + LOOSE_PAD * 2,
      },
      res.html,
    )
    const made = id && editable(id)
    return made ? done(id, made.variant.id, res.newId) : false
  }

  const ed = editable(screen.id)
  if (!ed) {
    emit({ type: 'toast', level: 'error', message: 'This screen can’t be edited right now' })
    return false
  }
  const res = insertDrawn(ed.variant.html, kind, {
    x: Math.round(x - screen.frame.x),
    y: Math.round(y - screen.frame.y),
    width,
    height,
  })
  const vid = commit(screen.id, res.html, kind === 'text' ? 'Added text' : 'Added shape')
  if (!vid) return false
  // A playing microflow takes clicks itself; what was just drawn needs edit mode.
  if (isMicroflow(screen)) useCanvas.getState().setFlowEditing(screen.id, true)
  return done(screen.id, vid, res.newId)
}

/** Open freshly drawn text for typing, once its frame is ready and shows it. */
export function startPendingTextEdit(screenId: ScreenId): void {
  const pending = useCanvas.getState().pendingText
  if (pending?.screenId !== screenId) return
  const selected = useUI.getState().selectedElement?.elementId === pending.elementId
  if (!selected || startTextEdit(screenId, pending.elementId))
    useCanvas.getState().setPendingText(null)
}

/** Insert a block after the selected element (or at the end of the selected screen's page). */
export function insertBlockAtSelection(kind: BlockKind): boolean {
  const screenId = selectionScreenId()
  const ed = screenId && editable(screenId)
  if (!screenId || !ed) return false
  const sel = useUI.getState().selectedElement
  const res = insertBlock(ed.variant.html, kind, sel?.screenId === screenId ? sel.elementId : null)
  if (!res) return false
  const label = BLOCKS.find((b) => b.kind === kind)!.label
  const vid = commit(screenId, res.html, `Added ${label.toLowerCase()}`)
  if (!vid) return false
  selectNew(screenId, vid, res.newId)
  return true
}

/** Delete the selected element (not the page root). */
export function deleteSelectedElement(): boolean {
  const sel = useUI.getState().selectedElement
  const ed = sel && editable(sel.screenId)
  if (!sel || !ed) return false
  const html = removeElement(ed.variant.html, sel.elementId)
  if (html === null) return false
  if (!commit(sel.screenId, html, 'Deleted element')) return false
  useUI.getState().selectScreens([sel.screenId])
  return true
}

/** Duplicate the selected element right after itself and select the copy. */
export function duplicateSelectedElement(): boolean {
  const sel = useUI.getState().selectedElement
  const ed = sel && editable(sel.screenId)
  if (!sel || !ed) return false
  const res = duplicateElement(ed.variant.html, sel.elementId)
  if (!res) return false
  const vid = commit(sel.screenId, res.html, 'Duplicated element')
  if (!vid) return false
  selectNew(sel.screenId, vid, res.newId)
  return true
}

/** Copy the selected element (not the page root) for pasteElementAtSelection. */
export function copySelectedElement(): boolean {
  const sel = useUI.getState().selectedElement
  const ed = sel && editable(sel.screenId)
  if (!sel || !ed) return false
  const html = ed.variant.html
  if (!getElementHtml(html, sel.elementId) || rootElementIds(html).includes(sel.elementId))
    return false
  useCanvas.getState().setCopiedElement({ html, elementId: sel.elementId })
  // Replaces any image on the system clipboard, which ⌘V would otherwise paste instead.
  void navigator.clipboard?.writeText(getElementHtml(html, sel.elementId)!)?.catch(() => {})
  return true
}

/**
 * Paste the copied element after the selected one (or at the end of the
 * selected screen's page) and select it.
 */
export function pasteElementAtSelection(): boolean {
  const copied = useCanvas.getState().copiedElement
  const screenId = selectionScreenId()
  const ed = screenId && editable(screenId)
  if (!copied || !screenId || !ed) return false
  const after = useUI.getState().selectedElement?.elementId ?? null
  const res = pasteElement(ed.variant.html, copied, after)
  if (!res) {
    emit({ type: 'toast', level: 'error', message: 'This element can’t be pasted here' })
    return false
  }
  const vid = commit(screenId, res.html, 'Pasted element')
  if (!vid) return false
  selectNew(screenId, vid, res.newId)
  return true
}

/** Move an element to another place in its screen (a finished drag), keeping it selected. */
export function moveElementTo(
  screenId: ScreenId,
  elementId: ElementId,
  targetId: ElementId,
  place: MovePlace,
): boolean {
  const ed = editable(screenId)
  if (!ed) return false
  const html = moveElement(ed.variant.html, elementId, targetId, place)
  if (html === null || html === ed.variant.html) return false
  const vid = commit(screenId, html, 'Moved element')
  if (!vid) return false
  selectNew(screenId, vid, elementId)
  return true
}

/** Put a drawn shape or text at a new spot on its page (a finished drag), keeping it selected. */
export function placeElementAt(
  screenId: ScreenId,
  elementId: ElementId,
  x: number,
  y: number,
): boolean {
  const ed = editable(screenId)
  const html = ed && placeElement(ed.variant.html, elementId, x, y)
  if (!html || html === ed.variant.html) return false
  const vid = commit(screenId, html, 'Moved element')
  if (!vid) return false
  selectNew(screenId, vid, elementId)
  return true
}

/** Give a drawn shape or text a new size (a finished resize), keeping it selected. */
export function resizeElementTo(
  screenId: ScreenId,
  elementId: ElementId,
  box: ResizedBox,
): boolean {
  const ed = editable(screenId)
  const html = ed && resizeElement(ed.variant.html, elementId, box)
  if (!html || html === ed.variant.html) return false
  const vid = commit(screenId, html, 'Resized element')
  if (!vid) return false
  selectNew(screenId, vid, elementId)
  return true
}

/** Ask the screen's frame to edit this element's text in place. */
export function startTextEdit(screenId: ScreenId, elementId: ElementId): boolean {
  if (!editable(screenId)) return false
  return sendToFrame(canvasFrameId(screenId), { target: 'dv-frame', type: 'edit-text', elementId })
}

/** A finished inline edit: the element's new inner HTML becomes the screen's new version. */
export function commitTextEdit(
  screenId: ScreenId,
  elementId: ElementId,
  innerHtml: string,
): boolean {
  const ed = editable(screenId)
  if (!ed) return false
  const html = setElementContent(ed.variant.html, elementId, innerHtml)
  if (html === null || html === ed.variant.html) return false
  const vid = commit(screenId, html, 'Edited text')
  if (!vid) return false
  const sel = useUI.getState().selectedElement
  if (sel?.screenId === screenId && sel.elementId === elementId) selectNew(screenId, vid, elementId)
  return true
}

/** Open the chat with the current selection as its context. */
export function askAI(prefill?: string): void {
  useCanvas.getState().setInsertMenu(false)
  useUI.getState().setRightPanel('chat')
  emit({ type: 'chat/focus-input', prefill })
}
