import type { ScreenId } from '@shared/types'
import { emit } from '../../lib/event-bus'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { runCanvasCommand } from './commands'
import { useCanvas } from './canvas-store'
import { useSettings } from '../../state/settings-store'
import { resolveShortcutWithOverrides } from '../settings/shortcuts'
import { isDrawTool } from './frame-tool'
import type { KeyLike, ShortcutAction } from './shortcuts'
import {
  copySelectedElement,
  deleteSelectedElement,
  duplicateSelectedElement,
  pasteElementAtSelection,
  selectionScreenId,
} from './edit-actions'

/**
 * Handles one key press for the editor, from the window or forwarded from a
 * screen frame (protocol `keydown`). Returns true when the key was used, so
 * the caller can preventDefault.
 */
export function handleShortcutKey(e: KeyLike): boolean {
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return false
  const ui = useUI.getState()
  if (ui.route.name !== 'project') {
    if ((e.metaKey || e.ctrlKey) && e.key === ',') {
      ui.openSettings()
      return true
    }
    return false
  }
  // Honours rebinding from Settings > Shortcuts; with none it is the canvas key map.
  const action = resolveShortcutWithOverrides(e, useSettings.getState().settings.shortcuts)
  return action ? perform(action) : false
}

/** Runs a shortcut action; returns true when it handled the key. */
export function perform(action: ShortcutAction): boolean {
  const ui = useUI.getState()
  const project = useProject.getState()
  const selected = ui.selectedScreenIds
  switch (action.type) {
    case 'tool':
      ui.setTool(action.tool)
      return true
    case 'frame-tool':
      ui.setTool('frame')
      return true
    case 'insert':
      if (!selectionScreenId()) return false
      useCanvas.getState().setInsertMenu(true)
      return true
    case 'zoom-in':
      return runCanvasCommand('zoomIn')
    case 'zoom-out':
      return runCanvasCommand('zoomOut')
    case 'zoom-to':
      return runCanvasCommand('zoomTo', action.zoom)
    case 'zoom-fit':
      emit({ type: 'canvas/zoom-to-fit' })
      return true
    case 'zoom-selection':
      return runCanvasCommand('zoomToSelection')
    case 'select-all':
      ui.selectScreens((project.project?.screens ?? []).map((s) => s.id))
      return true
    case 'duplicate': {
      if (ui.selectedElement) return duplicateSelectedElement()
      if (!selected.length) return false
      const ids = selected
        .map((id) => project.duplicateScreen(id))
        .filter((id): id is ScreenId => !!id)
      ui.selectScreens(ids)
      return true
    }
    case 'copy':
      return copySelectedElement()
    case 'paste':
      return pasteElementAtSelection()
    case 'delete':
      if (ui.selectedElement) return deleteSelectedElement()
      if (!selected.length) return false
      project.removeScreens(selected)
      ui.selectScreens([])
      return true
    case 'nudge': {
      if (!selected.length || ui.selectedElement) return false
      project.moveScreens(
        (project.project?.screens ?? [])
          .filter((s) => selected.includes(s.id))
          .map((s) => ({ id: s.id, x: s.frame.x + action.dx, y: s.frame.y + action.dy })),
      )
      return true
    }
    case 'escape':
      if (useCanvas.getState().insertMenuOpen) useCanvas.getState().setInsertMenu(false)
      else if (isDrawTool(ui.tool)) ui.setTool('move')
      else if (ui.selectedElement) ui.selectElement(null)
      else ui.selectScreens([])
      return true
    case 'settings':
      ui.openSettings()
      return true
    case 'chat':
      emit({ type: 'chat/focus-input' })
      return true
    case 'toggle-left-panel':
      ui.toggleLeftPanel()
      return true
    case 'toggle-rulers':
      useCanvas.getState().toggleRulers()
      return true
    case 'undo':
      project.undo()
      return true
    case 'redo':
      project.redo()
      return true
  }
}
