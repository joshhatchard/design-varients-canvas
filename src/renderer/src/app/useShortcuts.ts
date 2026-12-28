import { useEffect } from 'react'
import { handleShortcutKey, perform } from '../features/canvas/shortcut-actions'
import { pasteImage } from '../features/canvas/paste-image'
import { imageFiles } from '../features/chat/attachments'
import { resolveShortcutWithOverrides } from '../features/settings/shortcuts'
import { useSettings } from '../state/settings-store'
import { useUI } from '../state/ui-store'

const isField = (t: HTMLElement | null) =>
  !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)

/** ⌘V pressed in the app itself: the browser follows it with a `paste` event. */
function isNativePaste(e: KeyboardEvent): boolean {
  if (!(e.target instanceof Element) || !(e.metaKey || e.ctrlKey)) return false
  if (e.key.toLowerCase() !== 'v' || e.shiftKey || e.altKey) return false
  const overrides = useSettings.getState().settings.shortcuts
  return resolveShortcutWithOverrides(e, overrides)?.type === 'paste'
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
      if (isField(t)) return
      // Left to the `paste` event, which is the only way to see a pasted image.
      if (isNativePaste(e)) return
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
      if (useUI.getState().route.name !== 'project') return
      const [image] = imageFiles(e.clipboardData)
      if (image) void pasteImage(image)
      else if (!perform({ type: 'paste' })) return
      e.preventDefault()
    }
    window.addEventListener('keydown', h)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', h)
      window.removeEventListener('paste', paste)
    }
  }, [])
}
