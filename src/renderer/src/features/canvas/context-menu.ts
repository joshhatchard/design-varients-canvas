import type { Screen } from '@shared/types'
import { rootElementIds } from '@shared/html/edit'
import { getElementHtml } from '@shared/html/element-ids'
import { emit } from '../../lib/event-bus'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { generateElementVariants, generateScreenVariants } from '../../state/generation'
import { toggleMobilePatch, isMobile } from '../screens/device'
import { useCanvas, type MenuTarget } from './canvas-store'
import { runCanvasCommand } from './commands'
import { copySelectedElement, pasteElementAtSelection } from './edit-actions'

/** One row of a right-click menu. Ids are stable for tests and handlers. */
export interface MenuItem {
  id: MenuActionId
  label: string
  hint?: string
  danger?: boolean
  disabled?: boolean
}

export type MenuActionId =
  | 'rename'
  | 'duplicate'
  | 'delete'
  | 'vary-screen'
  | 'vary-element'
  | 'copy'
  | 'paste'
  | 'copy-html'
  | 'toggle-device'
  | 'zoom-to-screen'
  | 'select-screen'
  | 'zoom-fit'
  | 'select-all'
  | 'toggle-rulers'
  | 'toggle-minimap'

const findScreen = (id: string): Screen | undefined =>
  useProject.getState().project?.screens.find((s) => s.id === id)

/** Menu sections for a target; pure apart from reading the stores. */
export function menuItems(target: MenuTarget): MenuItem[][] {
  if (target.kind === 'canvas') {
    const c = useCanvas.getState()
    const empty = !(useProject.getState().project?.screens.length ?? 0)
    return [
      [
        { id: 'zoom-fit', label: 'Zoom to fit', hint: '⇧1', disabled: empty },
        { id: 'select-all', label: 'Select all', hint: '⌘A', disabled: empty },
      ],
      [
        { id: 'toggle-rulers', label: c.showRulers ? 'Hide rulers' : 'Show rulers', hint: '⇧R' },
        { id: 'toggle-minimap', label: c.showMinimap ? 'Hide minimap' : 'Show minimap' },
      ],
    ]
  }
  const screen = findScreen(target.screenId)
  const html = currentVariant(screen)?.html
  const hasHtml = !!html
  const canPaste = hasHtml && !!useCanvas.getState().copiedElement
  if (target.kind === 'element')
    return [
      [
        { id: 'vary-element', label: 'Vary this element' },
        { id: 'copy-html', label: 'Copy HTML' },
      ],
      [
        {
          id: 'copy',
          label: 'Copy',
          hint: '⌘C',
          disabled: !html || rootElementIds(html).includes(target.elementId),
        },
        { id: 'paste', label: 'Paste', hint: '⌘V', disabled: !canPaste },
      ],
      [
        { id: 'select-screen', label: 'Select screen' },
        { id: 'zoom-to-screen', label: 'Zoom to screen' },
      ],
    ]
  const multi = useUI.getState().selectedScreenIds.length > 1
  return [
    [
      { id: 'vary-screen', label: 'Vary page', disabled: !screen || multi },
      { id: 'copy-html', label: 'Copy HTML', disabled: !hasHtml || multi },
    ],
    [
      { id: 'rename', label: 'Rename', disabled: multi },
      {
        id: 'toggle-device',
        label: screen && isMobile(screen) ? 'Show as desktop' : 'Show as mobile',
        disabled: multi,
      },
      { id: 'zoom-to-screen', label: multi ? 'Zoom to selection' : 'Zoom to screen', hint: '⇧2' },
    ],
    [
      { id: 'paste', label: 'Paste', hint: '⌘V', disabled: !canPaste || multi },
      { id: 'duplicate', label: 'Duplicate', hint: '⌘D' },
      { id: 'delete', label: 'Delete', hint: '⌫', danger: true },
    ],
  ]
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    emit({ type: 'toast', level: 'success', message: 'HTML copied' })
  } catch {
    emit({ type: 'toast', level: 'error', message: 'Could not copy to the clipboard' })
  }
}

/** Runs a menu action on its target. */
export function runMenuAction(id: MenuActionId, target: MenuTarget): void {
  const ui = useUI.getState()
  const project = useProject.getState()
  const canvas = useCanvas.getState()
  switch (id) {
    case 'zoom-fit':
      emit({ type: 'canvas/zoom-to-fit' })
      return
    case 'select-all':
      ui.selectScreens((project.project?.screens ?? []).map((s) => s.id))
      return
    case 'toggle-rulers':
      canvas.toggleRulers()
      return
    case 'toggle-minimap':
      canvas.toggleMinimap()
      return
  }
  if (target.kind === 'canvas') return
  const screen = findScreen(target.screenId)
  if (!screen) return
  const selection = ui.selectedScreenIds.includes(screen.id) ? ui.selectedScreenIds : [screen.id]

  switch (id) {
    case 'select-screen':
      ui.selectScreens([screen.id])
      return
    case 'zoom-to-screen':
      if (target.kind === 'element' || selection.length === 1)
        emit({ type: 'canvas/focus-screen', screenId: screen.id })
      else runCanvasCommand('zoomToSelection')
      return
    case 'rename':
      ui.selectScreens([screen.id])
      canvas.setRenaming(screen.id)
      return
    case 'toggle-device':
      project.updateScreen(screen.id, toggleMobilePatch(screen))
      return
    case 'duplicate': {
      const ids = selection.map((sid) => project.duplicateScreen(sid)).filter((x) => x !== null)
      ui.selectScreens(ids)
      return
    }
    case 'delete':
      project.removeScreens(selection)
      ui.selectScreens([])
      return
    case 'vary-screen':
      void generateScreenVariants(screen.id, `Fresh take on ${screen.name}`)
      return
    case 'vary-element':
      if (target.kind === 'element') {
        ui.selectElement(target)
        void generateElementVariants(screen.id, target.elementId, 'Alternatives for this element')
      }
      return
    case 'copy':
      if (target.kind !== 'element') return
      ui.selectElement(target)
      copySelectedElement()
      return
    case 'paste':
      if (target.kind === 'element') ui.selectElement(target)
      else if (ui.selectedElement?.screenId !== screen.id) ui.selectScreens([screen.id])
      pasteElementAtSelection()
      return
    case 'copy-html': {
      const html = currentVariant(screen)?.html ?? ''
      const text = target.kind === 'element' ? getElementHtml(html, target.elementId) : html
      if (text) void copyText(text)
      return
    }
  }
}
