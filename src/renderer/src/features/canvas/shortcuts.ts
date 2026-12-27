/**
 * Pure key → action mapping for the editor's global shortcuts (Figma-like).
 * `app/useShortcuts.ts` listens on window and performs the action.
 */
export type ShortcutAction =
  | { type: 'tool'; tool: 'move' | 'hand' | 'rect' | 'ellipse' | 'text' | 'sticky' | 'comment' }
  /** F: draw a frame (separate from `tool` so Settings' move/hand bindings are unaffected). */
  | { type: 'frame-tool' }
  /** /: quick-insert a block by the selection. */
  | { type: 'insert' }
  | { type: 'zoom-in' }
  | { type: 'zoom-out' }
  | { type: 'zoom-to'; zoom: number }
  | { type: 'zoom-fit' }
  | { type: 'zoom-selection' }
  | { type: 'select-all' }
  | { type: 'delete' }
  | { type: 'duplicate' }
  | { type: 'copy' }
  | { type: 'paste' }
  | { type: 'nudge'; dx: number; dy: number }
  | { type: 'escape' }
  | { type: 'settings' }
  | { type: 'chat' }
  | { type: 'toggle-left-panel' }
  | { type: 'toggle-rulers' }
  | { type: 'undo' }
  | { type: 'redo' }

export interface KeyLike {
  key: string
  code: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export function resolveShortcut(e: KeyLike): ShortcutAction | null {
  const mod = e.metaKey || e.ctrlKey
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key

  if (mod) {
    if (key === 'z') return { type: e.shiftKey ? 'redo' : 'undo' }
    if (key === 'y') return { type: 'redo' }
    if (e.key === '=' || e.key === '+' || e.code === 'Equal') return { type: 'zoom-in' }
    if (e.key === '-' || e.key === '_' || e.code === 'Minus') return { type: 'zoom-out' }
    if (e.key === '0' || e.code === 'Digit0') return { type: 'zoom-to', zoom: 1 }
    if (key === 'a') return { type: 'select-all' }
    if (key === 'd') return { type: 'duplicate' }
    if (key === 'c' && !e.shiftKey && !e.altKey) return { type: 'copy' }
    if (key === 'v' && !e.shiftKey && !e.altKey) return { type: 'paste' }
    if (key === 'k') return { type: 'chat' }
    if (e.key === ',') return { type: 'settings' }
    if (e.key === '\\' || e.code === 'Backslash') return { type: 'toggle-left-panel' }
    return null
  }
  if (e.altKey) return null

  if (e.shiftKey) {
    if (e.code === 'KeyR' || e.key === 'R') return { type: 'toggle-rulers' }
    if (e.code === 'Digit1' || e.key === '!') return { type: 'zoom-fit' }
    if (e.code === 'Digit2' || e.key === '@') return { type: 'zoom-selection' }
    if (e.code === 'Digit0' || e.key === ')') return { type: 'zoom-to', zoom: 1 }
  }
  const step = e.shiftKey ? 10 : 1
  switch (e.key) {
    case 'ArrowLeft':
      return { type: 'nudge', dx: -step, dy: 0 }
    case 'ArrowRight':
      return { type: 'nudge', dx: step, dy: 0 }
    case 'ArrowUp':
      return { type: 'nudge', dx: 0, dy: -step }
    case 'ArrowDown':
      return { type: 'nudge', dx: 0, dy: step }
    case 'Backspace':
    case 'Delete':
      return { type: 'delete' }
    case 'Escape':
      return { type: 'escape' }
    case '+':
    case '=':
      return { type: 'zoom-in' }
    case '-':
      return { type: 'zoom-out' }
  }
  if (e.key === '/') return { type: 'insert' }
  if (e.shiftKey) return null
  if (key === 'f') return { type: 'frame-tool' }
  if (key === 'v') return { type: 'tool', tool: 'move' }
  if (key === 'h') return { type: 'tool', tool: 'hand' }
  if (key === 'r') return { type: 'tool', tool: 'rect' }
  if (key === 'o') return { type: 'tool', tool: 'ellipse' }
  if (key === 't') return { type: 'tool', tool: 'text' }
  if (key === 's') return { type: 'tool', tool: 'sticky' }
  if (key === 'c') return { type: 'tool', tool: 'comment' }
  return null
}
