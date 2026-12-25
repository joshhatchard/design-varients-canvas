/** Display helpers for keyboard bindings like "mod+shift+k". */
export type ShortcutOS = 'mac' | 'other'

export function detectShortcutOS(): ShortcutOS {
  if (typeof navigator === 'undefined') return 'other'
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? 'mac' : 'other'
}

const MAC: Record<string, string> = {
  mod: '⌘',
  meta: '⌘',
  ctrl: '⌃',
  alt: '⌥',
  shift: '⇧',
  enter: '↩',
  backspace: '⌫',
  delete: '⌦',
  escape: 'Esc',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  space: 'Space',
  tab: '⇥',
}
const OTHER: Record<string, string> = {
  mod: 'Ctrl',
  meta: 'Win',
  ctrl: 'Ctrl',
  alt: 'Alt',
  shift: 'Shift',
  enter: 'Enter',
  backspace: 'Backspace',
  delete: 'Del',
  escape: 'Esc',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  space: 'Space',
  tab: 'Tab',
}

/**
 * Splits a binding like "mod+shift+k" into display keys for the current OS.
 * "mod" is ⌘ on macOS and Ctrl elsewhere. A literal "+" key is written "plus".
 */
export function shortcutKeys(binding: string, os: ShortcutOS = detectShortcutOS()): string[] {
  const table = os === 'mac' ? MAC : OTHER
  return binding
    .split('+')
    .filter(Boolean)
    .map((raw) => {
      const k = raw.trim().toLowerCase()
      if (k === 'plus') return '+'
      if (table[k]) return table[k]
      return k.length === 1 ? k.toUpperCase() : k[0]!.toUpperCase() + k.slice(1)
    })
}

/** "mod+shift+k" -> "⌘⇧K" on macOS, "Ctrl+Shift+K" elsewhere. */
export function formatShortcut(binding: string, os: ShortcutOS = detectShortcutOS()): string {
  return shortcutKeys(binding, os).join(os === 'mac' ? '' : '+')
}
