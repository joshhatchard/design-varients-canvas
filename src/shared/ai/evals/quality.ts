import type { DesignTokens, TokenSection } from '../../types/design-system'
import { findTokenViolations } from '../tokens'

/**
 * Quality checks for generated output, used by the eval set
 * (evals.test.ts) to compare prompt changes against recorded responses.
 * Pure string checks: they run anywhere and cost nothing.
 *
 * A score is the share of weighted checks that pass (0-100). Checks are
 * deliberately simple and explainable, so a failing eval says what to fix.
 */

export interface QualityCheck {
  id: string
  pass: boolean
  weight: number
  detail?: string
}

export interface QualityReport {
  score: number
  checks: QualityCheck[]
  failed: string[]
}

function report(checks: QualityCheck[]): QualityReport {
  const total = checks.reduce((n, c) => n + c.weight, 0)
  const got = checks.filter((c) => c.pass).reduce((n, c) => n + c.weight, 0)
  return {
    score: total ? Math.round((got / total) * 100) : 0,
    checks,
    failed: checks.filter((c) => !c.pass).map((c) => c.id),
  }
}

const tags = (html: string, tag: string): string[] =>
  html.match(new RegExp(`<${tag}\\b[^>]*>`, 'gi')) ?? []

/** Number of top-level elements (ignores whitespace and comments). */
export function rootCount(html: string): number {
  const re = /<(\/?)([a-z][\w-]*)\b[^>]*?(\/?)>/gi
  const voids = new Set([
    'img',
    'br',
    'hr',
    'input',
    'meta',
    'link',
    'source',
    'path',
    'circle',
    'rect',
    'line',
    'polyline',
    'polygon',
    'use',
  ])
  let depth = 0
  let roots = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const [, close, name, selfClose] = m
    const isVoid = voids.has(name!.toLowerCase()) || !!selfClose
    if (close) depth = Math.max(0, depth - 1)
    else {
      if (depth === 0) roots++
      if (!isVoid) depth++
    }
  }
  return roots
}

const PLACEHOLDER =
  /lorem ipsum|dolor sit amet|\bfeature [1-9]\b|\btitle here\b|\bplaceholder text\b|\bcompany name\b|\bacme\b/i
const ALLOWED_IMG = /^(?:https:\/\/picsum\.photos\/|data:image\/svg\+xml|#)/i

export interface ScreenExpectations {
  tokens: DesignTokens
  /** 'page' for whole screens, 'element' for one replaced element. */
  kind: 'page' | 'element'
  /** data-dv-id values that must survive (edits, element variants). */
  keepIds?: string[]
}

export function scoreScreen(html: string, x: ScreenExpectations): QualityReport {
  const checks: QualityCheck[] = []
  const push = (id: string, pass: boolean, weight: number, detail?: string) =>
    checks.push({ id, pass, weight, ...(detail && !pass ? { detail } : {}) })

  push('has-markup', /<[a-z]/i.test(html), 5)
  const roots = rootCount(html)
  push('single-root', roots === 1, 3, `${roots} root elements`)
  const violations = findTokenViolations(html, x.tokens)
  push('tokens-only', violations.length === 0, 5, violations.slice(0, 5).join('; '))
  push('no-inline-style', !/\sstyle\s*=/i.test(html), 2)
  push('no-script', !/<script\b|\son[a-z]+\s*=/i.test(html), 5)

  const imgs = tags(html, 'img')
  push(
    'img-alt',
    imgs.every((t) => /\salt\s*=/i.test(t)),
    2,
    `${imgs.filter((t) => !/\salt\s*=/.test(t)).length} images without alt`,
  )
  push(
    'img-hosts',
    imgs.every((t) => ALLOWED_IMG.test(/\ssrc\s*=\s*"([^"]*)"/i.exec(t)?.[1] ?? '#')),
    2,
  )
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/gi) ?? []
  push(
    'buttons-labelled',
    buttons.every(
      (b) => /aria-label\s*=\s*"[^"]+"/i.test(b) || b.replace(/<[^>]+>/g, '').trim().length > 0,
    ),
    2,
  )
  push('real-copy', !PLACEHOLDER.test(html), 3)

  const usesInteractive = buttons.length > 0 || tags(html, 'input').length > 0
  if (usesInteractive && x.tokens.components)
    push('component-classes', /\bds-(?:btn|input|card|badge|nav-link)/.test(html), 2)

  if (x.kind === 'page') {
    push('landmarks', /<main\b/i.test(html) && /<(?:header|nav)\b/i.test(html), 2)
    push('heading', /<h1\b/i.test(html), 2)
    push('substantial', html.length > 800, 2, `${html.length} characters`)
  }
  for (const id of x.keepIds ?? []) push(`keeps-${id}`, html.includes(`data-dv-id="${id}"`), 4)

  return report(checks)
}

// ---------------------------------------------------------------------------
// Design-system candidates

/** Parse #rgb, #rrggbb or rgb(r g b) into 0-255 channels; null for other formats. */
export function parseColor(value: string): [number, number, number] | null {
  const v = value.trim()
  let m = /^#([0-9a-f]{3})$/i.exec(v)
  if (m) return [...m[1]!].map((c) => parseInt(c + c, 16)) as [number, number, number]
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(v)
  if (m)
    return [0, 2, 4].map((i) => parseInt(m![1]!.slice(i, i + 2), 16)) as [number, number, number]
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(v)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  return null
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** WCAG contrast ratio, or null when a colour isn't in a format we read. */
export function contrastRatio(a: string, b: string): number | null {
  const ca = parseColor(a)
  const cb = parseColor(b)
  if (!ca || !cb) return null
  const [l1, l2] = [luminance(ca), luminance(cb)].sort((x, y) => y - x)
  return (l1! + 0.05) / (l2! + 0.05)
}

/** Foreground/background pairs that must reach WCAG AA for body text. */
export const CONTRAST_PAIRS: [string, string][] = [
  ['foreground', 'background'],
  ['surface-foreground', 'surface'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['muted-foreground', 'background'],
  ['accent-foreground', 'accent'],
  ['destructive-foreground', 'destructive'],
]

const SECTIONS: TokenSection[] = ['colors', 'typography', 'radius', 'spacing', 'shadows']

export function scoreDesignSystem(
  candidate: { label?: string; tokens?: Partial<DesignTokens> } | null,
  current: DesignTokens,
  section?: TokenSection,
): QualityReport {
  const checks: QualityCheck[] = []
  const push = (id: string, pass: boolean, weight: number, detail?: string) =>
    checks.push({ id, pass, weight, ...(detail && !pass ? { detail } : {}) })
  const t = candidate?.tokens
  push('has-tokens', !!t && typeof t === 'object', 5)
  if (!t) return report(checks)
  push('has-label', !!candidate?.label?.trim(), 1)

  const missing = Object.keys(current.colors).filter((k) => !t.colors?.[k])
  push('all-colour-keys', missing.length === 0, 4, `missing ${missing.join(', ')}`)
  const unreadable = Object.entries(t.colors ?? {}).filter(
    ([, v]) => typeof v !== 'string' || !/^(#|rgb|hsl|oklch|oklab|lab|lch|color\()/i.test(v.trim()),
  )
  push('valid-colours', unreadable.length === 0, 3, unreadable.map(([k]) => k).join(', '))

  const low: string[] = []
  for (const [fg, bg] of CONTRAST_PAIRS) {
    const r = contrastRatio(t.colors?.[fg] ?? '', t.colors?.[bg] ?? '')
    if (r !== null && r < 4.5) low.push(`${fg} on ${bg} ${r.toFixed(2)}:1`)
  }
  push('contrast-aa', low.length === 0, 4, low.join('; '))

  const fonts = t.typography?.fonts
  push('fonts', !!fonts?.sans?.family && !!fonts?.display?.family && !!fonts?.mono?.family, 2)
  push('shape', !!t.radius?.md && !!t.shadows?.md, 1)

  if (section) {
    const changedOther = SECTIONS.filter(
      (s) => s !== section && JSON.stringify(t[s]) !== JSON.stringify(current[s]),
    )
    push('section-only', changedOther.length === 0, 4, `also changed ${changedOther.join(', ')}`)
    push('section-changed', JSON.stringify(t[section]) !== JSON.stringify(current[section]), 2)
  }
  return report(checks)
}
