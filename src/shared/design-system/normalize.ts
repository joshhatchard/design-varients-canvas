import type {
  ColorTokens,
  DesignTokens,
  FontToken,
  RadiusTokens,
  ShadowTokens,
  TokenSection,
} from '../types/design-system'
import { parseColor, toHex } from './color'
import { sanitizeComponents } from './components'
import { DEFAULT_TOKENS } from './defaults'

/**
 * Turns untrusted token input (AI output, imports, pasted JSON, old projects)
 * into a complete, safe DesignTokens object. Anything missing or invalid falls
 * back to `base`. Values end up inside CSS, so every string is checked against
 * a strict shape (no `;`, `{`, `}` or `<` can get through).
 */

type Loose = Record<string, unknown>
const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

const COLOR_NAME = /^[a-z][a-z0-9-]{0,31}$/
const LENGTH = /^(?:0|\d{1,4}(?:\.\d+)?(?:px|rem|em|%))$/
const SHADOW = /^[a-z0-9#.,%()/\s-]{1,240}$/i
const FAMILY = /^[a-z0-9 \-_.&']{1,60}$/i

export function safeColor(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const c = parseColor(v)
  return c ? toHex(c, true) : null
}

export function safeLength(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) return `${Math.max(0, Math.round(v))}px`
  if (typeof v !== 'string') return null
  const t = v.trim()
  return LENGTH.test(t) ? t : null
}

export function safeShadow(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t === 'none' || SHADOW.test(t) ? t : null
}

export function safeFamily(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(/["`]/g, '').split(',')[0]!.trim()
  return FAMILY.test(t) ? t : null
}

function normalizeColors(input: unknown, base: ColorTokens): ColorTokens {
  const out: ColorTokens = { ...base }
  if (!isObj(input)) return out
  for (const [k, v] of Object.entries(input)) {
    if (!COLOR_NAME.test(k)) continue
    const c = safeColor(v)
    if (c) out[k] = c
  }
  return out
}

function normalizeFont(input: unknown, base: FontToken): FontToken {
  if (typeof input === 'string') {
    const family = safeFamily(input)
    return family ? { family, googleFont: family } : base
  }
  if (!isObj(input)) return base
  const family = safeFamily(input.family) ?? base.family
  const googleFont =
    input.googleFont === undefined
      ? family === base.family
        ? base.googleFont
        : undefined
      : (safeFamily(input.googleFont) ?? undefined)
  const weights = Array.isArray(input.weights)
    ? [
        ...new Set(
          input.weights
            .map((w) => Math.round(num(w, 100, 900, NaN) / 100) * 100)
            .filter((w) => Number.isFinite(w)),
        ),
      ].sort((a, b) => a - b)
    : base.weights
  return {
    family,
    ...(googleFont ? { googleFont } : {}),
    ...(weights?.length ? { weights } : {}),
  }
}

export function normalizeTokens(input: unknown, base: DesignTokens = DEFAULT_TOKENS): DesignTokens {
  const src = isObj(input) ? input : {}
  const colors = normalizeColors(src.colors, base.colors)

  let darkColors: Partial<ColorTokens> | undefined
  const darkSrc = 'darkColors' in src ? src.darkColors : base.darkColors
  if (isObj(darkSrc)) {
    darkColors = {}
    for (const [k, v] of Object.entries(darkSrc)) {
      const c = COLOR_NAME.test(k) ? safeColor(v) : null
      if (c) darkColors[k] = c
    }
    if (!Object.keys(darkColors).length) darkColors = undefined
  }

  const t = isObj(src.typography) ? src.typography : {}
  const fonts = isObj(t.fonts) ? t.fonts : {}
  const bt = base.typography
  const typography = {
    fonts: {
      sans: normalizeFont(fonts.sans, bt.fonts.sans),
      display: normalizeFont(fonts.display, bt.fonts.display),
      mono: normalizeFont(fonts.mono, bt.fonts.mono),
    },
    baseSize: num(t.baseSize, 10, 24, bt.baseSize),
    scaleRatio: num(t.scaleRatio, 1.05, 1.7, bt.scaleRatio),
    lineHeight: num(t.lineHeight, 1, 2.2, bt.lineHeight),
    headingTracking: num(t.headingTracking, -0.1, 0.2, bt.headingTracking),
  }

  const r = isObj(src.radius) ? src.radius : {}
  const radius = Object.fromEntries(
    (Object.keys(base.radius) as (keyof RadiusTokens)[]).map((k) => [
      k,
      safeLength(r[k]) ?? base.radius[k],
    ]),
  ) as unknown as RadiusTokens

  const sp = isObj(src.spacing) ? src.spacing : {}
  const density = ['compact', 'comfortable', 'spacious'].includes(sp.density as string)
    ? (sp.density as DesignTokens['spacing']['density'])
    : base.spacing.density
  const spacing = { unit: num(sp.unit, 2, 8, base.spacing.unit), density }

  const sh = isObj(src.shadows) ? src.shadows : {}
  const shadows = Object.fromEntries(
    (Object.keys(base.shadows) as (keyof ShadowTokens)[]).map((k) => [
      k,
      safeShadow(sh[k]) ?? base.shadows[k],
    ]),
  ) as unknown as ShadowTokens

  const components = sanitizeComponents(
    (isObj(src.components) ? src.components : base.components) as never,
    Object.keys(colors),
  )

  return {
    colors,
    ...(darkColors ? { darkColors } : {}),
    typography,
    radius,
    spacing,
    shadows,
    components,
  }
}

/** Older projects and partial imports: fill everything missing from defaults. */
export function withTokenDefaults(tokens: Partial<DesignTokens> | undefined): DesignTokens {
  return normalizeTokens(tokens, DEFAULT_TOKENS)
}

export const SECTION_LABELS: Record<TokenSection, string> = {
  colors: 'Colour',
  typography: 'Type',
  spacing: 'Spacing',
  radius: 'Radius',
  shadows: 'Shadows',
  components: 'Components',
}

export const ALL_SECTIONS = Object.keys(SECTION_LABELS) as TokenSection[]

/** Which sections differ between two token sets (for labelling candidates). */
export function changedSections(a: DesignTokens, b: DesignTokens): TokenSection[] {
  return ALL_SECTIONS.filter((s) => {
    const left = s === 'colors' ? [a.colors, a.darkColors] : a[s]
    const right = s === 'colors' ? [b.colors, b.darkColors] : b[s]
    return JSON.stringify(left) !== JSON.stringify(right)
  })
}
