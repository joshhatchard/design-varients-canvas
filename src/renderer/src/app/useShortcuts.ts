import { useEffect } from 'react'
import { handleShortcutKey } from '../features/canvas/shortcut-actions'
import { pasteChordAction, pasteFromClipboard } from '../features/canvas/paste-image'
import { imageFiles } from '../features/chat/attachments'

const isField = (t: HTMLElement | null) =>
  !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)

/** ⌘V still bound to Paste: a `paste` event follows it, here or in the frame that forwarded it. */
function isPasteChord(e: KeyboardEvent): boolean {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return false
  return e.key.toLowerCase() === 'v' && pasteChordAction()?.type === 'paste'
}

/**
 * Global keyboard shortcuts (key map in features/canvas/shortcuts.ts, actions in
 * features/canvas/shortcut-actions.ts):
 * V / H tools · ⇧1 fit · ⇧2 selection · ⇧0 / ⌘0 100% · ⌘+ / ⌘- zoom ·
 * ⌘A select all screens · ⌘D duplicate · ⌘C / ⌘V copy and paste an element
 * (⌘V also pastes a clipboard image as a new frame) ·
 * Delete/Backspace remove screens ·
 * arrows nudge (⇧ = 10) · ⇧R rulers · Esc clear · ⌘\ sidebar · ⌘K chat · ⌘, settings ·
 * ⌘Z undo · ⇧⌘Z / ⌘Y redo. Keys pressed inside a screen frame are forwarded
 * by the frame and handled the same way (see ScreenNode).
 */
export function useShortcuts(): void {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.defaultPrevented || isField(t)) return
      // Left to the `paste` event, which is the only way to see a pasted image.
      if (isPasteChord(e)) return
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
    const paste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (isField(t) || t?.closest?.('[role="dialog"]')) return
      if (pasteFromClipboard(imageFiles(e.clipboardData)[0])) e.preventDefault()
    }
    window.addEventListener('keydown', h)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', h)
      window.removeEventListener('paste', paste)
    }
  }, [])
}
