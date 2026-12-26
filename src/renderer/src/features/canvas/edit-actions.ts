import {
  DEVICE_SIZES,
  MICROFLOW_SIZE,
  type DevicePreset,
  type ElementId,
  type ScreenId,
  type VariantId,
} from '@shared/types'
import {
  BLOCKS,
  blankPageHtml,
  duplicateElement,
  insertBlock,
  removeElement,
  setElementContent,
  type BlockKind,
} from '@shared/html/edit'
import { emit } from '../../lib/event-bus'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { deviceForSize } from '../screens/device'
import { sendToFrame } from '../screens/frame-registry'
import { getMicroflowTemplate } from '@shared/microflows/templates'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import { useCanvas } from './canvas-store'
import { nextFrameName, nextMicroflowName } from './frame-tool'

/**
 * Direct manipulation on the canvas: new frames, inline text edits, delete,
 * duplicate and quick insert. Each edit is one new current version of the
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
): ScreenId | null {
  const store = useProject.getState()
  if (!store.project) return null
  const sz = size ?? DEVICE_SIZES[useCanvas.getState().framePreset]
  const id = store.addScreen({
    name: nextFrameName(store.project.screens.map((s) => s.name)),
    device: deviceForSize(sz.width, sz.height),
    at,
    size: { width: sz.width, height: sz.height },
    html: blankPageHtml(),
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
