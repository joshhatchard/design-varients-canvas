import { parseColor, type Rgb } from '../design-system/color'
import { typeScale } from '../design-system/css'
import type { DesignTokens } from '../types/design-system'

/**
 * The file the Figma plugin (plugins/figma) imports: every exported screen as
 * a tree of laid-out boxes, text runs, SVGs and images with absolute
 * positions, plus the design tokens so the plugin can create Figma variables
 * and bind matching colours and radii to them.
 *
 * The app writes it (features/export/figma-capture.ts) from the same hidden
 * render the HTML and PNG exports use, so what lands in Figma matches the
 * canvas. Plain JSON, no Figma types, so it's shared by both sides.
 */
export const FIGMA_EXPORT_FORMAT = 'variant-figma'
export const FIGMA_EXPORT_VERSION = 1

/** sRGB 0..1, as Figma wants it. */
export interface FColor {
  r: number
  g: number
  b: number
  a: number
}

export interface FFill {
  color: FColor
  /** Design-token colour this matches (bound to its Figma variable), e.g. "primary". */
  token?: string
}

export interface FShadow {
  color: FColor
  x: number
  y: number
  blur: number
  spread: number
  inset: boolean
}

interface FBase {
  name: string
  /** Position relative to the parent node, px. */
  x: number
  y: number
  w: number
  h: number
  opacity?: number
}

export interface FFrame extends FBase {
  type: 'frame'
  fills: FFill[]
  stroke?: { fill: FFill; weight: number }
  /** Corner radii: top-left, top-right, bottom-right, bottom-left. */
  radius?: [number, number, number, number]
  /** Design-token radius this matches ("md", "full"...). */
  radiusToken?: string
  shadows?: FShadow[]
  clip?: boolean
  children: FNode[]
}

export interface FText extends FBase {
  type: 'text'
  characters: string
  fontFamily: string
  fontWeight: number
  italic: boolean
  fontSize: number
  /** px */
  lineHeight: number | null
  /** px */
  letterSpacing: number
  align: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED'
  fill: FFill
  decoration?: 'UNDERLINE' | 'STRIKETHROUGH'
  /** Text wraps inside a fixed width (block text) or keeps its natural width (one line). */
  wrap: boolean
}

export interface FSvg extends FBase {
  type: 'svg'
  svg: string
}

export interface FImage extends FBase {
  type: 'image'
  /** data: URL (PNG/JPEG/GIF/WebP), or null when the image couldn't be fetched. */
  src: string | null
  fit: 'FILL' | 'FIT'
  radius?: [number, number, number, number]
}

export type FNode = FFrame | FText | FSvg | FImage

export interface FScreen {
  name: string
  width: number
  height: number
  /** Where the screen sat on the canvas, so frames keep their arrangement. */
  canvasX: number
  canvasY: number
  root: FFrame
}

export interface FTokens {
  colors: Record<string, string>
  darkColors?: Record<string, string>
  /** px */
  radius: Record<string, number>
  /** Base spacing unit, px. */
  spacing: number
  fonts: { sans: string; display: string; mono: string }
  /** Type scale steps, px. */
  fontSizes: Record<string, number>
}

export interface FigmaExport {
  format: typeof FIGMA_EXPORT_FORMAT
  version: typeof FIGMA_EXPORT_VERSION
  projectName: string
  exportedAt: string
  tokens: FTokens
  screens: FScreen[]
}

const px = (v: string) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

export function tokensForFigma(tokens: DesignTokens): FTokens {
  return {
    colors: { ...tokens.colors },
    ...(tokens.darkColors
      ? {
          darkColors: Object.fromEntries(
            Object.entries(tokens.darkColors).filter(
              (e): e is [string, string] => typeof e[1] === 'string',
            ),
          ),
        }
      : {}),
    radius: Object.fromEntries(Object.entries(tokens.radius).map(([k, v]) => [k, px(v)])),
    spacing: tokens.spacing.unit,
    fonts: {
      sans: tokens.typography.fonts.sans.family,
      display: tokens.typography.fonts.display.family,
      mono: tokens.typography.fonts.mono.family,
    },
    fontSizes: Object.fromEntries(
      Object.entries(typeScale(tokens.typography.baseSize, tokens.typography.scaleRatio)).map(
        ([k, v]) => [k, Math.round(px(v) * 100) / 100],
      ),
    ),
  }
}

const toF = (c: Rgb): FColor => ({ r: c.r / 255, g: c.g / 255, b: c.b / 255, a: c.a })

/**
 * Parses a computed CSS colour into Figma's 0..1 sRGB. Handles what Chrome
 * returns from getComputedStyle: rgb()/rgba(), hex, `color(srgb …)` and the
 * oklab()/oklch() that Tailwind v4's colour-mix opacity produces.
 */
export function cssColorToFigma(input: string): FColor | null {
  const v = input.trim().toLowerCase()
  if (!v || v === 'none' || v === 'transparent') return null
  const basic = parseColor(v)
  if (basic) return toF(basic)
  const fn = /^(color|oklab|oklch)\(([^)]*)\)$/.exec(v)
  if (!fn) return null
  const [main, alphaPart] = fn[2]!.split('/')
  const parts = main!.trim().split(/\s+/)
  const alpha = alphaPart === undefined ? 1 : parsePct(alphaPart.trim(), 1)
  if (fn[1] === 'color') {
    if (parts[0] !== 'srgb' || parts.length < 4) return null
    const [r, g, b] = parts.slice(1, 4).map((p) => parsePct(p, 1))
    return clampColor({ r: r!, g: g!, b: b!, a: alpha })
  }
  const L = Math.max(0, parsePct(parts[0] ?? '0', 1))
  let a: number
  let b: number
  if (fn[1] === 'oklab') {
    a = parsePct(parts[1] ?? '0', 0.4)
    b = parsePct(parts[2] ?? '0', 0.4)
  } else {
    const C = parsePct(parts[1] ?? '0', 0.4)
    const H = (parseFloat(parts[2] ?? '0') * Math.PI) / 180
    a = C * Math.cos(H)
    b = C * Math.sin(H)
  }
  return clampColor({ ...oklabToSrgb(L, a, b), a: alpha })
}

function parsePct(p: string, scale: number): number {
  if (p === 'none') return 0
  return p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p)
}

function clampColor(c: FColor): FColor {
  const k = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)
  return { r: k(c.r), g: k(c.g), b: k(c.b), a: k(c.a) }
}

function oklabToSrgb(L: number, a: number, b: number): Omit<FColor, 'a'> {
  const l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = {
    r: 4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    g: -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    b: -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  }
  const gamma = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)
  return { r: gamma(lin.r), g: gamma(lin.g), b: gamma(lin.b) }
}

/** Finds the token colour a computed colour came from (exact match at 8-bit precision). */
export function colorTokenIndex(colors: Record<string, string>): (c: FColor) => string | undefined {
  const key = (c: FColor) =>
    [c.r, c.g, c.b].map((n) => Math.round(n * 255)).join(',') + (c.a < 1 ? `/${c.a}` : '')
  const map = new Map<string, string>()
  for (const [name, value] of Object.entries(colors)) {
    const c = cssColorToFigma(value)
    if (c && !map.has(key(c))) map.set(key(c), name)
  }
  return (c) => (c.a === 1 ? map.get(key(c)) : undefined)
}

export function radiusTokenIndex(
  radius: Record<string, number>,
): (r: number) => string | undefined {
  const entries = Object.entries(radius)
  return (r) => {
    if (r >= 9999) return entries.find(([, v]) => v >= 9999)?.[0]
    return entries.find(([, v]) => Math.abs(v - r) < 0.5)?.[0]
  }
}

/** Figma font style name for a CSS weight ("Semi Bold" is how most Google fonts spell it). */
export function fontStyleFor(weight: number, italic: boolean): string[] {
  const names: Record<number, string[]> = {
    100: ['Thin'],
    200: ['ExtraLight', 'Extra Light'],
    300: ['Light'],
    400: ['Regular'],
    500: ['Medium'],
    600: ['SemiBold', 'Semi Bold'],
    700: ['Bold'],
    800: ['ExtraBold', 'Extra Bold'],
    900: ['Black'],
  }
  const w = Math.min(900, Math.max(100, Math.round(weight / 100) * 100))
  const base = names[w]!
  if (!italic) return base
  return [...base.map((n) => (n === 'Regular' ? 'Italic' : `${n} Italic`)), ...base]
}

export function isFigmaExport(v: unknown): v is FigmaExport {
  return (
    !!v &&
    typeof v === 'object' &&
    (v as FigmaExport).format === FIGMA_EXPORT_FORMAT &&
    Array.isArray((v as FigmaExport).screens)
  )
}
