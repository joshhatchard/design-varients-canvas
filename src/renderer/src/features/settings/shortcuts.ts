/**
 * Keyboard shortcut registry. One place that names every command, its default
 * binding and how to match a KeyboardEvent, so the Settings > Shortcuts page,
 * tooltips and the global handler (app/useShortcuts.ts) agree. The ids map
 * one-to-one onto the canvas workstream's ShortcutAction (features/canvas/shortcuts.ts).
 *
 * Bindings are strings like "mod+shift+k": modifiers in the order
 * mod, ctrl, alt, shift, then one key. "mod" is Cmd on macOS and Ctrl
 * elsewhere; "ctrl" is only used on macOS for the real Control key.
 */
import type { ShortcutOS } from '../../components/ui/shortcut-format'
import { detectShortcutOS } from '../../components/ui/shortcut-format'
import { resolveShortcut, type ShortcutAction } from '../canvas/shortcuts'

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
  { id: 'tool.rect', label: 'Rectangle', group: 'Tools', defaultBinding: 'r' },
  { id: 'tool.ellipse', label: 'Ellipse', group: 'Tools', defaultBinding: 'o' },
  { id: 'tool.text', label: 'Text', group: 'Tools', defaultBinding: 't' },
  { id: 'tool.sticky', label: 'Sticky note', group: 'Tools', defaultBinding: 's' },
  { id: 'tool.comment', label: 'Comment', group: 'Tools', defaultBinding: 'c' },
  { id: 'canvas.zoomToFit', label: 'Zoom to fit', group: 'Canvas', defaultBinding: 'shift+1' },
  {
    id: 'canvas.zoomSelection',
    label: 'Zoom to selection',
    group: 'Canvas',
    defaultBinding: 'shift+2',
  },
  { id: 'canvas.zoomIn', label: 'Zoom in', group: 'Canvas', defaultBinding: 'mod+=' },
  { id: 'canvas.zoomOut', label: 'Zoom out', group: 'Canvas', defaultBinding: 'mod+-' },
  { id: 'canvas.zoom100', label: 'Zoom to 100%', group: 'Canvas', defaultBinding: 'mod+0' },
  {
    id: 'view.toggleLeftPanel',
    label: 'Show or hide sidebar',
    group: 'View',
    defaultBinding: 'mod+\\',
  },
  {
    id: 'view.toggleRulers',
    label: 'Show or hide rulers',
    group: 'View',
    defaultBinding: 'shift+r',
  },
  { id: 'ai.focusChat', label: 'Ask AI (focus chat)', group: 'AI', defaultBinding: 'mod+k' },
  { id: 'edit.undo', label: 'Undo', group: 'Edit', defaultBinding: 'mod+z' },
  { id: 'edit.redo', label: 'Redo', group: 'Edit', defaultBinding: 'mod+shift+z' },
  { id: 'edit.selectAll', label: 'Select all screens', group: 'Edit', defaultBinding: 'mod+a' },
  { id: 'edit.duplicate', label: 'Duplicate', group: 'Edit', defaultBinding: 'mod+d' },
  { id: 'edit.copy', label: 'Copy element', group: 'Edit', defaultBinding: 'mod+c' },
  {
    id: 'edit.paste',
    label: 'Paste element (images paste with ⌘V / Ctrl+V)',
    group: 'Edit',
    defaultBinding: 'mod+v',
  },
  { id: 'edit.delete', label: 'Delete', group: 'Edit', defaultBinding: 'backspace' },
  { id: 'edit.deselect', label: 'Deselect', group: 'Edit', defaultBinding: 'escape' },
  { id: 'app.settings', label: 'Settings', group: 'App', defaultBinding: 'mod+,' },
] as const satisfies readonly ShortcutDef[]

export type ShortcutId = (typeof SHORTCUTS)[number]['id']

export const SHORTCUT_GROUPS: ShortcutGroup[] = ['Tools', 'Canvas', 'View', 'AI', 'Edit', 'App']

/** Fixed keys shown for reference (not rebindable). */
export const FIXED_SHORTCUTS = [
  { label: 'Nudge selection', binding: 'arrowleft' },
  { label: 'Nudge by 10', binding: 'shift+arrowleft' },
] as const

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

/** The registry command a canvas action belongs to (null for nudges and other fixed keys). */
export function commandIdForAction(action: ShortcutAction): ShortcutId | null {
  switch (action.type) {
    case 'tool':
      return `tool.${action.tool}`
    case 'zoom-in':
      return 'canvas.zoomIn'
    case 'zoom-out':
      return 'canvas.zoomOut'
    case 'zoom-to':
      return action.zoom === 1 ? 'canvas.zoom100' : null
    case 'zoom-fit':
      return 'canvas.zoomToFit'
    case 'zoom-selection':
      return 'canvas.zoomSelection'
    case 'select-all':
      return 'edit.selectAll'
    case 'duplicate':
      return 'edit.duplicate'
    case 'copy':
      return 'edit.copy'
    case 'paste':
      return 'edit.paste'
    case 'delete':
      return 'edit.delete'
    case 'escape':
      return 'edit.deselect'
    case 'settings':
      return 'app.settings'
    case 'chat':
      return 'ai.focusChat'
    case 'toggle-left-panel':
      return 'view.toggleLeftPanel'
    case 'toggle-rulers':
      return 'view.toggleRulers'
    case 'undo':
      return 'edit.undo'
    case 'redo':
      return 'edit.redo'
    default:
      // Nudges, and any canvas action added later that isn't in the registry yet.
      return null
  }
}

const ACTIONS: Record<ShortcutId, ShortcutAction> = {
  'tool.move': { type: 'tool', tool: 'move' },
  'tool.hand': { type: 'tool', tool: 'hand' },
  'tool.rect': { type: 'tool', tool: 'rect' },
  'tool.ellipse': { type: 'tool', tool: 'ellipse' },
  'tool.text': { type: 'tool', tool: 'text' },
  'tool.sticky': { type: 'tool', tool: 'sticky' },
  'tool.comment': { type: 'tool', tool: 'comment' },
  'canvas.zoomToFit': { type: 'zoom-fit' },
  'canvas.zoomSelection': { type: 'zoom-selection' },
  'canvas.zoomIn': { type: 'zoom-in' },
  'canvas.zoomOut': { type: 'zoom-out' },
  'canvas.zoom100': { type: 'zoom-to', zoom: 1 },
  'view.toggleLeftPanel': { type: 'toggle-left-panel' },
  'view.toggleRulers': { type: 'toggle-rulers' },
  'ai.focusChat': { type: 'chat' },
  'edit.undo': { type: 'undo' },
  'edit.redo': { type: 'redo' },
  'edit.selectAll': { type: 'select-all' },
  'edit.duplicate': { type: 'duplicate' },
  'edit.copy': { type: 'copy' },
  'edit.paste': { type: 'paste' },
  'edit.delete': { type: 'delete' },
  'edit.deselect': { type: 'escape' },
  'app.settings': { type: 'settings' },
}

/**
 * Drop-in replacement for the canvas `resolveShortcut(e)` that honours the
 * user's rebinding from Settings > Shortcuts. With no overrides it is exactly
 * the canvas key map (aliases like ⌘Y and Delete included). A rebound command
 * answers to its new keys only, and keys it used to own fall through.
 */
export function resolveShortcutWithOverrides(
  e: KeyLike,
  overrides: Record<string, string> | undefined,
  os: ShortcutOS = detectShortcutOS(),
): ShortcutAction | null {
  const custom = Object.keys(overrides ?? {})
  if (custom.length === 0) return resolveShortcut(e)
  const binding = bindingFromEvent(e, os)
  if (binding) {
    const resolved = resolveShortcuts(overrides)
    const hit = custom.find((id) => resolved[id as ShortcutId] === binding) as
      ShortcutId | undefined
    if (hit) return ACTIONS[hit]
  }
  const fallback = resolveShortcut(e)
  const owner = fallback && commandIdForAction(fallback)
  if (owner && overrides?.[owner] !== undefined) return null
  return fallback
}
