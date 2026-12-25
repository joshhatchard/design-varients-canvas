import { useEffect } from 'react'
import type { ScreenId } from '@shared/types'
import { emit } from '../lib/event-bus'
import { useProject } from '../state/project-store'
import { useUI } from '../state/ui-store'
import { runCanvasCommand } from '../features/canvas/commands'
import { useCanvas } from '../features/canvas/canvas-store'
import { resolveShortcut, type ShortcutAction } from '../features/canvas/shortcuts'

/**
 * Global keyboard shortcuts (key map in features/canvas/shortcuts.ts):
 * V / H tools · ⇧1 fit · ⇧2 selection · ⇧0 / ⌘0 100% · ⌘+ / ⌘- zoom ·
 * ⌘A select all screens · ⌘D duplicate · Delete/Backspace remove screens ·
 * arrows nudge (⇧ = 10) · ⇧R rulers · Esc clear · ⌘\ layers panel · ⌘K chat · ⌘, settings ·
 * ⌘Z undo · ⇧⌘Z / ⌘Y redo (project-store history, lead PR #1).
 */
export function useShortcuts(): void {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (useUI.getState().route.name !== 'project') {
        if ((e.metaKey || e.ctrlKey) && e.key === ',') useUI.getState().openSettings()
        return
      }
      const action = resolveShortcut(e)
      if (!action) return
      if (perform(action)) e.preventDefault()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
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
      if (!selected.length) return false
      const ids = selected
        .map((id) => project.duplicateScreen(id))
        .filter((id): id is ScreenId => !!id)
      ui.selectScreens(ids)
      return true
    }
    case 'delete':
      if (!selected.length || ui.selectedElement) return false
      selected.forEach((id) => project.removeScreen(id))
      ui.selectScreens([])
      return true
    case 'nudge': {
      if (!selected.length || ui.selectedElement) return false
      for (const s of project.project?.screens ?? [])
        if (selected.includes(s.id))
          project.updateScreen(s.id, {
            frame: { ...s.frame, x: s.frame.x + action.dx, y: s.frame.y + action.dy },
          })
      return true
    }
    case 'escape':
      if (ui.selectedElement) ui.selectElement(null)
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
    case 'redo': {
      // undo/redo arrive with the lead's history PR; call them only if present.
      const fn = (project as Partial<Record<'undo' | 'redo', () => void>>)[action.type]
      if (!fn) return false
      fn()
      return true
    }
  }
}
