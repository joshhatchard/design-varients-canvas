/**
 * Keyboard shortcut registry. One place that names every command, its default
 * binding and how to match a KeyboardEvent, so the Settings > Shortcuts page,
 * tooltips and the global handler (app/useShortcuts.ts) agree.
 *
 * Bindings are strings like "mod+shift+k": modifiers in the order
 * mod, ctrl, alt, shift, then one key. "mod" is Cmd on macOS and Ctrl
 * elsewhere; "ctrl" is only used on macOS for the real Control key.
 */
import type { ShortcutOS } from '../../components/ui/shortcut-format'
import { detectShortcutOS } from '../../components/ui/shortcut-format'

export type ShortcutGroup = 'Tools' | 'Canvas' | 'View' | 'AI' | 'Edit' | 'App'

export interface ShortcutDef {
  id: string
  label: string
  group: ShortcutGroup
  defaultBinding: string
}

export const SHORTCUTS = [
  { id: 'tool.move', label: 'Move tool', group: 'Tools', defaultBinding: 'v' },
  { id: 'tool.hand', label: 'Hand tool', group: 'Tools', defaultBinding: 'h' },
  { id: 'tool.frame', label: 'Frame tool', group: 'Tools', defaultBinding: 'f' },
  { id: 'tool.text', label: 'Text tool', group: 'Tools', defaultBinding: 't' },
  { id: 'tool.comment', label: 'Comment tool', group: 'Tools', defaultBinding: 'c' },
  { id: 'canvas.zoomToFit', label: 'Zoom to fit', group: 'Canvas', defaultBinding: 'shift+1' },
  { id: 'canvas.zoomIn', label: 'Zoom in', group: 'Canvas', defaultBinding: 'mod+=' },
  { id: 'canvas.zoomOut', label: 'Zoom out', group: 'Canvas', defaultBinding: 'mod+-' },
  { id: 'canvas.zoom100', label: 'Zoom to 100%', group: 'Canvas', defaultBinding: 'mod+0' },
  {
    id: 'view.toggleLeftPanel',
    label: 'Show or hide left panel',
    group: 'View',
    defaultBinding: 'mod+\\',
  },
  {
    id: 'view.designSystem',
    label: 'Open design system',
    group: 'View',
    defaultBinding: 'mod+shift+d',
  },
  { id: 'ai.focusChat', label: 'Ask AI (focus chat)', group: 'AI', defaultBinding: 'mod+k' },
  { id: 'ai.variants', label: 'Variants of selection', group: 'AI', defaultBinding: 'g' },
  { id: 'edit.undo', label: 'Undo', group: 'Edit', defaultBinding: 'mod+z' },
  { id: 'edit.redo', label: 'Redo', group: 'Edit', defaultBinding: 'mod+shift+z' },
  { id: 'edit.duplicate', label: 'Duplicate', group: 'Edit', defaultBinding: 'mod+d' },
  { id: 'edit.delete', label: 'Delete', group: 'Edit', defaultBinding: 'backspace' },
  { id: 'edit.deselect', label: 'Deselect', group: 'Edit', defaultBinding: 'escape' },
  { id: 'app.settings', label: 'Settings', group: 'App', defaultBinding: 'mod+,' },
  { id: 'app.export', label: 'Export code', group: 'App', defaultBinding: 'mod+e' },
  { id: 'app.home', label: 'Go to projects', group: 'App', defaultBinding: 'mod+shift+h' },
] as const satisfies readonly ShortcutDef[]

export type ShortcutId = (typeof SHORTCUTS)[number]['id']

export const SHORTCUT_GROUPS: ShortcutGroup[] = ['Tools', 'Canvas', 'View', 'AI', 'Edit', 'App']

const MODIFIER_ORDER = ['mod', 'ctrl', 'alt', 'shift'] as const
const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'Fn', 'OS'])

/** Put modifiers in canonical order and lower-case everything. */
export function normalizeBinding(binding: string): string {
  const parts = binding
    .toLowerCase()
    .split('+')
    .map((p) => p.trim())
  // "mod++" (literal plus) splits into trailing empty strings.
  const key = parts.filter((p) => p !== '' && !(MODIFIER_ORDER as readonly string[]).includes(p))
  const mods = MODIFIER_ORDER.filter((m) => parts.includes(m))
  const last = key[key.length - 1] ?? (binding.endsWith('+') ? 'plus' : '')
  return [...mods, last].filter(Boolean).join('+')
}

type KeyLike = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>

function keyName(e: KeyLike): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null
  // Physical letters and digits, so Shift+1 is "shift+1" not "!" and
  // Option+K on macOS isn't "˚".
  const m = /^(Key([A-Z])|Digit([0-9]))$/.exec(e.code)
  if (m) return (m[2] ?? m[3]!).toLowerCase()
  if (e.key === ' ') return 'space'
  if (e.key === '+') return 'plus'
  return e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase()
}

/** The binding a keydown event represents, or null for a lone modifier key. */
export function bindingFromEvent(e: KeyLike, os: ShortcutOS = detectShortcutOS()): string | null {
  const key = keyName(e)
  if (!key) return null
  const mods: string[] = []
  if (os === 'mac' ? e.metaKey : e.ctrlKey) mods.push('mod')
  if (os === 'mac' && e.ctrlKey) mods.push('ctrl')
  if (e.altKey) mods.push('alt')
  if (e.shiftKey) mods.push('shift')
  return [...mods, key].join('+')
}

export function matchesBinding(
  e: KeyLike,
  binding: string,
  os: ShortcutOS = detectShortcutOS(),
): boolean {
  const b = bindingFromEvent(e, os)
  return b !== null && b === normalizeBinding(binding)
}

/** Every command's effective binding: user override, else the default. Empty string = unbound. */
export function resolveShortcuts(
  overrides: Record<string, string> | undefined,
): Record<ShortcutId, string> {
  const out = {} as Record<ShortcutId, string>
  for (const s of SHORTCUTS) {
    const o = overrides?.[s.id]
    out[s.id] = o === undefined ? s.defaultBinding : o === '' ? '' : normalizeBinding(o)
  }
  return out
}

/** Bindings used by more than one command: binding -> command ids. */
export function findConflicts(resolved: Record<string, string>): Map<string, string[]> {
  const byBinding = new Map<string, string[]>()
  for (const [id, b] of Object.entries(resolved)) {
    if (!b) continue
    byBinding.set(b, [...(byBinding.get(b) ?? []), id])
  }
  return new Map([...byBinding].filter(([, ids]) => ids.length > 1))
}

/** The command a keydown triggers, given the user's overrides. */
export function commandForEvent(
  e: KeyLike,
  overrides: Record<string, string> | undefined,
  os: ShortcutOS = detectShortcutOS(),
): ShortcutId | null {
  const b = bindingFromEvent(e, os)
  if (!b) return null
  const resolved = resolveShortcuts(overrides)
  return (SHORTCUTS.find((s) => resolved[s.id] === b)?.id ?? null) as ShortcutId | null
}

/** Settings value after setting one command: drops the override when it equals the default. */
export function withShortcut(
  overrides: Record<string, string> | undefined,
  id: ShortcutId,
  binding: string | null,
): Record<string, string> {
  const next = { ...overrides }
  const def = SHORTCUTS.find((s) => s.id === id)!.defaultBinding
  if (binding === null) delete next[id]
  else {
    const b = binding === '' ? '' : normalizeBinding(binding)
    if (b === def) delete next[id]
    else next[id] = b
  }
  return next
}
