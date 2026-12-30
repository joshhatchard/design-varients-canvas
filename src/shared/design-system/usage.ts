import type { DesignTokens } from '../types/design-system'
import { COMPONENT_CLASSES } from './components'

/**
 * How often each token is used across screen HTML (the "used 38×" counts in
 * the design-system editor), plus page and layer totals.
 */
export interface TokenUsage {
  pages: number
  layers: number
  colors: Record<string, number>
  radius: Record<string, number>
  shadows: Record<string, number>
  fonts: Record<'sans' | 'display' | 'mono', number>
  components: Record<string, number>
}

const COLOR_PREFIX =
  '(?:bg|text|border(?:-[trblxyse])?|ring|ring-offset|outline|divide|fill|stroke|decoration|from|via|to|accent|caret|shadow)'

/** Which of these colours appear in the sources, as a class or a CSS variable. */
export function colorsInUse(names: string[], sources: string[]): string[] {
  return names.filter((name) => {
    const re = new RegExp(`(?:${COLOR_PREFIX}-|--color-)${name}(?![\\w-])`)
    return sources.some((s) => re.test(s))
  })
}

function classTokens(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/\bclass\s*=\s*"([^"]*)"/gi)) out.push(...m[1]!.split(/\s+/))
  return out.filter(Boolean).map((c) => c.slice(c.lastIndexOf(':') + 1)) // drop variants like hover:
}

export function tokenUsage(tokens: DesignTokens, htmls: string[]): TokenUsage {
  const colorNames = Object.keys(tokens.colors).sort((a, b) => b.length - a.length)
  const colorRe = new RegExp(`^${COLOR_PREFIX}-(${colorNames.join('|')})(?:/\\d+)?$`)
  const usage: TokenUsage = {
    pages: htmls.filter((h) => h.trim()).length,
    layers: 0,
    colors: Object.fromEntries(Object.keys(tokens.colors).map((k) => [k, 0])),
    radius: Object.fromEntries(Object.keys(tokens.radius).map((k) => [k, 0])),
    shadows: Object.fromEntries(Object.keys(tokens.shadows).map((k) => [k, 0])),
    fonts: { sans: 0, display: 0, mono: 0 },
    components: Object.fromEntries(Object.values(COMPONENT_CLASSES).map((k) => [k, 0])),
  }
  for (const html of htmls) {
    usage.layers += (html.match(/\sdata-dv-id=/g) ?? []).length
    for (const cls of classTokens(html)) {
      const c = colorRe.exec(cls)
      if (c) usage.colors[c[1]!] = (usage.colors[c[1]!] ?? 0) + 1
      const r = /^rounded(?:-[a-z]{1,2})?-(sm|md|lg|xl|full)$/.exec(cls)
      if (r && r[1]! in usage.radius) usage.radius[r[1]!]!++
      const s = /^shadow-(sm|md|lg)$/.exec(cls)
      if (s) usage.shadows[s[1]!]!++
      const f = /^font-(sans|display|mono)$/.exec(cls)
      if (f) usage.fonts[f[1] as 'sans']++
      if (cls in usage.components) usage.components[cls]!++
    }
  }
  return usage
}
