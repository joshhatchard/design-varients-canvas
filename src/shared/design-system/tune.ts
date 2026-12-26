import type { ColorTokens, DesignTokens, FontToken, RadiusTokens } from '../types/design-system'
import { bestForeground, isDark, mix, normalizeHex } from './color'
import { paletteFrom } from './presets'

/**
 * The few human controls of the design-system fine-tune view, as pure token
 * transforms: font, spacing, corner radius, accent colour, and a light/dark
 * preview. The full token editor stays available behind "Advanced"; these
 * cover what most people actually change.
 */

// ── Spacing ──────────────────────────────────────────────────────────────

export type SpacingStep = 'compact' | 'default' | 'roomy'

export const SPACING_STEPS: { value: SpacingStep; label: string; unit: number }[] = [
  { value: 'compact', label: 'Compact', unit: 3 },
  { value: 'default', label: 'Default', unit: 4 },
  { value: 'roomy', label: 'Roomy', unit: 5 },
]

const DENSITY: Record<SpacingStep, DesignTokens['spacing']['density']> = {
  compact: 'compact',
  default: 'comfortable',
  roomy: 'spacious',
}

export function withSpacing(tokens: DesignTokens, step: SpacingStep): DesignTokens {
  const s = SPACING_STEPS.find((x) => x.value === step)!
  return { ...tokens, spacing: { unit: s.unit, density: DENSITY[step] } }
}

/** The step closest to the tokens' spacing unit. */
export function spacingStep(tokens: DesignTokens): SpacingStep {
  return closest(SPACING_STEPS, (s) => Math.abs(s.unit - tokens.spacing.unit)).value
}

// ── Corner radius ────────────────────────────────────────────────────────

export type RadiusStep = 'sharp' | 'soft' | 'round' | 'pill'

export const RADIUS_STEPS: {
  value: RadiusStep
  label: string
  values: Omit<RadiusTokens, 'full'>
}[] = [
  { value: 'sharp', label: 'Sharp', values: { sm: '0px', md: '2px', lg: '4px', xl: '6px' } },
  { value: 'soft', label: 'Soft', values: { sm: '4px', md: '6px', lg: '10px', xl: '14px' } },
  { value: 'round', label: 'Round', values: { sm: '6px', md: '10px', lg: '14px', xl: '20px' } },
  { value: 'pill', label: 'Pill', values: { sm: '10px', md: '16px', lg: '24px', xl: '32px' } },
]

const px = (v: string) => {
  const n = parseFloat(v)
  if (!Number.isFinite(n)) return 0
  return v.endsWith('rem') || v.endsWith('em') ? n * 16 : n
}

/** Sets sm..xl to the step; `full` (avatars, pills) is left as it is. */
export function withRadius(tokens: DesignTokens, step: RadiusStep): DesignTokens {
  const s = RADIUS_STEPS.find((x) => x.value === step)!
  return { ...tokens, radius: { ...s.values, full: tokens.radius.full } }
}

/** The step whose md radius is closest to the tokens'. */
export function radiusStep(tokens: DesignTokens): RadiusStep {
  const md = px(tokens.radius.md)
  return closest(RADIUS_STEPS, (s) => Math.abs(px(s.values.md) - md)).value
}

// ── Fonts ────────────────────────────────────────────────────────────────

export interface CuratedFont {
  family: string
  /** Shown under the name in the picker, e.g. "Geometric sans". */
  note: string
  weights: number[]
}

const f = (family: string, note: string, weights = [400, 500, 600, 700]): CuratedFont => ({
  family,
  note,
  weights,
})

/** A short list on purpose: each one is distinct and reliable as a Google Font. */
export const HEADING_FONTS: CuratedFont[] = [
  f('Inter', 'Neutral sans', [600, 700, 800]),
  f('Geist', 'Crisp, technical', [500, 600, 700]),
  f('Space Grotesk', 'Quirky grotesk', [500, 600, 700]),
  f('Manrope', 'Rounded, modern', [600, 700, 800]),
  f('Bricolage Grotesque', 'Characterful', [600, 700, 800]),
  f('Fraunces', 'Soft serif', [600, 700, 800]),
  f('Playfair Display', 'Editorial serif', [600, 700, 800]),
  f('Instrument Serif', 'Elegant serif', [400]),
]

export const BODY_FONTS: CuratedFont[] = [
  f('Inter', 'Neutral sans'),
  f('Geist', 'Crisp, technical'),
  f('DM Sans', 'Friendly sans'),
  f('Plus Jakarta Sans', 'Warm sans'),
  f('IBM Plex Sans', 'Engineered sans'),
  f('Nunito', 'Rounded sans', [400, 600, 700, 800]),
  f('Source Serif 4', 'Readable serif', [400, 600]),
  f('Lora', 'Book serif', [400, 500, 600, 700]),
]

function fontToken(family: string, list: CuratedFont[], fallback: FontToken): FontToken {
  const known = list.find((x) => x.family === family)
  return {
    family,
    googleFont: family,
    weights: known?.weights ?? fallback.weights ?? [400, 700],
  }
}

/** Heading font = `display`, body font = `sans`. */
export function withFonts(
  tokens: DesignTokens,
  fonts: { heading?: string; body?: string },
): DesignTokens {
  const cur = tokens.typography.fonts
  return {
    ...tokens,
    typography: {
      ...tokens.typography,
      fonts: {
        ...cur,
        display: fonts.heading ? fontToken(fonts.heading, HEADING_FONTS, cur.display) : cur.display,
        sans: fonts.body ? fontToken(fonts.body, BODY_FONTS, cur.sans) : cur.sans,
      },
    },
  }
}

/** The curated list, plus the tokens' own font if it isn't in it (so the picker can show it). */
export function fontChoices(list: CuratedFont[], current: string): CuratedFont[] {
  return list.some((x) => x.family === current) ? list : [f(current, 'Current'), ...list]
}

// ── Accent colour ────────────────────────────────────────────────────────

/** Swatches offered next to the system's own colour. */
export const ACCENT_SWATCHES = [
  '#4f46e5',
  '#2563eb',
  '#0891b2',
  '#059669',
  '#65a30d',
  '#d97706',
  '#ea580c',
  '#e11d48',
  '#c026d3',
  '#18181b',
]

/**
 * Sets the brand colour (`primary`, its foreground and the focus `ring`), in
 * dark overrides too, so buttons, links and highlights all follow.
 */
export function withAccent(tokens: DesignTokens, color: string): DesignTokens {
  const hex = normalizeHex(color)
  if (!hex) return tokens
  const fg = bestForeground(hex)
  const colors: ColorTokens = {
    ...tokens.colors,
    primary: hex,
    'primary-foreground': fg,
    ring: hex,
  }
  const darkColors = tokens.darkColors
    ? { ...tokens.darkColors, primary: hex, 'primary-foreground': fg, ring: hex }
    : undefined
  return { ...tokens, colors, ...(darkColors ? { darkColors } : {}) }
}

export function accentOf(tokens: DesignTokens): string {
  return normalizeHex(tokens.colors.primary) ?? tokens.colors.primary
}

/** The system's own accent first, then the stock swatches (without a duplicate). */
export function accentChoices(own: string): string[] {
  const o = normalizeHex(own) ?? own
  return [o, ...ACCENT_SWATCHES.filter((c) => c !== o)]
}

// ── Light / dark preview ────────────────────────────────────────────────

export type Appearance = 'light' | 'dark'

export function appearanceOf(tokens: DesignTokens): Appearance {
  return isDark(tokens.colors.background) ? 'dark' : 'light'
}

/**
 * Tokens for previewing in light or dark. Uses the system's own dark colours
 * when it has them; otherwise derives a palette around the same brand colours.
 * Preview only: nothing here is saved.
 */
export function forAppearance(tokens: DesignTokens, mode: Appearance): DesignTokens {
  if (appearanceOf(tokens) === mode) return tokens
  if (mode === 'dark' && tokens.darkColors && Object.keys(tokens.darkColors).length)
    return { ...tokens, colors: { ...tokens.colors, ...tokens.darkColors } as ColorTokens }
  const c = tokens.colors
  const derived = paletteFrom(
    mode === 'dark'
      ? {
          background: mix('#0b0c0f', c.primary, 0.04),
          foreground: '#ececf1',
          primary: c.primary,
          accent: c.accent,
        }
      : {
          background: '#ffffff',
          foreground: mix('#0a0a0b', c.primary, 0.06),
          primary: c.primary,
          accent: c.accent,
        },
  )
  // Keep any extra named colours the system defines (chart-1, brand-2, ...).
  return { ...tokens, colors: { ...c, ...derived } }
}

// ── Helpers ──────────────────────────────────────────────────────────────

function closest<T>(list: readonly T[], distance: (x: T) => number): T {
  let best = list[0] as T
  let bestD = Infinity
  for (const x of list) {
    const d = distance(x)
    if (d < bestD) {
      best = x
      bestD = d
    }
  }
  return best
}

/** Five colours that sum a system up, for palette dots on cards. */
export function paletteDots(tokens: DesignTokens): string[] {
  const c = tokens.colors
  return [c.background, c.surface, c.primary, c.accent, c.foreground]
}

/** "Space Grotesk + Inter", or one name when heading and body match. */
export function fontPair(tokens: DesignTokens): string {
  const f = tokens.typography.fonts
  return f.display.family === f.sans.family
    ? f.sans.family
    : `${f.display.family} + ${f.sans.family}`
}
