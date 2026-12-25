import type { DesignTokens, TokenSection } from '../types/design-system'

/**
 * Token-level diff between two token sets, for the "Proposed change" view:
 * one row per changed value, which the user can untick before applying.
 */

export type TokenChangeKind = 'color' | 'length' | 'font' | 'number' | 'shadow' | 'classes' | 'text'

export interface TokenChange {
  /** Dot path into DesignTokens, e.g. "colors.primary", "radius.md". */
  path: string
  section: TokenSection
  /** Short display name, e.g. "primary", "radius/md", "font/display". */
  label: string
  kind: TokenChangeKind
  before: string | undefined
  after: string | undefined
}

const SECTION_OF: Record<string, TokenSection> = {
  colors: 'colors',
  darkColors: 'colors',
  typography: 'typography',
  radius: 'radius',
  spacing: 'spacing',
  shadows: 'shadows',
  components: 'components',
}

function flatten(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  if (obj === null || obj === undefined) return out
  if (typeof obj !== 'object' || Array.isArray(obj)) {
    out[prefix] = Array.isArray(obj) ? obj.join(', ') : String(obj)
    return out
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    // A font is one row (family), its weights another.
    Object.assign(out, flatten(v, prefix ? `${prefix}.${k}` : k))
  }
  return out
}

function describe(path: string): { label: string; kind: TokenChangeKind } {
  const parts = path.split('.')
  const [root] = parts
  if (root === 'colors') return { label: parts[1]!, kind: 'color' }
  if (root === 'darkColors') return { label: `${parts[1]} (dark)`, kind: 'color' }
  if (root === 'radius') return { label: `radius/${parts[1]}`, kind: 'length' }
  if (root === 'shadows') return { label: `shadow/${parts[1]}`, kind: 'shadow' }
  if (root === 'components') return { label: `component/${parts[1]}`, kind: 'classes' }
  if (root === 'spacing')
    return { label: `spacing/${parts[1]}`, kind: parts[1] === 'unit' ? 'number' : 'text' }
  if (root === 'typography') {
    if (parts[1] === 'fonts') {
      const which = parts[2]!
      if (parts[3] === 'family') return { label: `font/${which}`, kind: 'font' }
      return { label: `font/${which} ${parts[3]}`, kind: 'text' }
    }
    return { label: `type/${parts[1]}`, kind: 'number' }
  }
  return { label: path, kind: 'text' }
}

export function diffTokens(before: DesignTokens, after: DesignTokens): TokenChange[] {
  const a = flatten(before)
  const b = flatten(after)
  const paths = [...new Set([...Object.keys(a), ...Object.keys(b)])]
  return paths
    .filter((p) => a[p] !== b[p])
    .map((path) => ({
      path,
      section: SECTION_OF[path.split('.')[0]!] ?? 'colors',
      ...describe(path),
      before: a[path],
      after: b[path],
    }))
}

function getAt(obj: unknown, path: string[]): unknown {
  return path.reduce<unknown>(
    (o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined),
    obj,
  )
}

/**
 * Applies only the selected changes from `after` onto `before`. Fonts move as
 * a whole (family + googleFont + weights) so a picked family loads correctly.
 */
export function applyChanges(
  before: DesignTokens,
  after: DesignTokens,
  selectedPaths: Iterable<string>,
): DesignTokens {
  const next = structuredClone(before) as unknown as Record<string, unknown>
  for (const path of selectedPaths) {
    let parts = path.split('.')
    if (parts[0] === 'typography' && parts[1] === 'fonts') parts = parts.slice(0, 3)
    const value = getAt(after, parts)
    let target = next
    for (const key of parts.slice(0, -1)) {
      if (!target[key] || typeof target[key] !== 'object') target[key] = {}
      target = target[key] as Record<string, unknown>
    }
    const last = parts[parts.length - 1]!
    if (value === undefined) delete target[last]
    else target[last] = structuredClone(value)
  }
  return next as unknown as DesignTokens
}
