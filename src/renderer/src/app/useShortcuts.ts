import { useEffect } from 'react'
import { emit } from '../lib/event-bus'
import { useUI } from '../state/ui-store'
import { useProject } from '../state/project-store'

/** Global keyboard shortcuts. TODO(canvas workstream): undo/redo, delete, duplicate, zoom keys. */
export function useShortcuts(): void {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) useProject.getState().redo()
        else useProject.getState().undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        useProject.getState().redo()
      } else if (e.key === 'v' && !mod) useUI.getState().setTool('move')
      else if (e.key === 'h' && !mod) useUI.getState().setTool('hand')
      else if (e.key === '!' || (e.shiftKey && e.code === 'Digit1'))
        emit({ type: 'canvas/zoom-to-fit' })
      else if (e.key === ',' && mod) useUI.getState().openSettings()
      else if (e.key === 'k' && mod) {
        e.preventDefault()
        emit({ type: 'chat/focus-input' })
      } else if (e.key === 'Escape') useUI.getState().selectElement(null)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
}
