import { useEffect } from 'react'
import { handleShortcutKey } from '../features/canvas/shortcut-actions'

/**
 * Global keyboard shortcuts (key map in features/canvas/shortcuts.ts, actions in
 * features/canvas/shortcut-actions.ts):
 * V / H tools · ⇧1 fit · ⇧2 selection · ⇧0 / ⌘0 100% · ⌘+ / ⌘- zoom ·
 * ⌘A select all screens · ⌘D duplicate · ⌘C / ⌘V copy and paste an element ·
 * Delete/Backspace remove screens ·
 * arrows nudge (⇧ = 10) · ⇧R rulers · Esc clear · ⌘\ sidebar · ⌘K chat · ⌘, settings ·
 * ⌘Z undo · ⇧⌘Z / ⌘Y redo. Keys pressed inside a screen frame are forwarded
 * by the frame and handled the same way (see ScreenNode).
 */
export function useShortcuts(): void {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      // Text selected outside a field (a chat reply): ⌘C copies that text. Keys
      // forwarded from a frame are dispatched on window, so they don't count.
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'c' &&
        t instanceof Element &&
        window.getSelection()?.toString()
      )
        return
      if (handleShortcutKey(e)) e.preventDefault()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
}
