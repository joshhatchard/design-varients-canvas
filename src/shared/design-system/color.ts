/**
 * Small colour toolkit for the design system: parsing, conversion, WCAG
 * contrast, and helpers to derive foregrounds and neutral steps. No
 * dependencies, works in main, renderer and tests.
 */

export interface Rgb {
  r: number
  g: number
  b: number
  /** 0..1 */
  a: number
}

export interface Hsl {
  /** 0..360 */
  h: number
  /** 0..100 */
  s: number
  /** 0..100 */
  l: number
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

const NAMED: Record<string, string> = {
  white: '#ffffff',
  black: '#000000',
  transparent: '#00000000',
  red: '#ff0000',
  blue: '#0000ff',
  green: '#008000',
  gray: '#808080',
  grey: '#808080',
}

/** Parses #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba() and hsl()/hsla(). */
export function parseColor(input: string): Rgb | null {
  const v = input.trim().toLowerCase()
  if (NAMED[v]) return parseColor(NAMED[v])
  const hex = /^#([0-9a-f]{3,8})$/.exec(v)
  if (hex) {
    let h = hex[1]!
    if (h.length === 3 || h.length === 4)
      h = h
        .split('')
        .map((c) => c + c)
        .join('')
    if (h.length !== 6 && h.length !== 8) return null
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 }
  }
  const fn = /^(rgba?|hsla?)\(([^)]+)\)$/.exec(v)
  if (!fn) return null
  const parts = fn[2]!
    .replace(/\s*\/\s*/, ' / ')
    .split(/[\s,]+/)
    .filter((p) => p && p !== '/')
  if (parts.length < 3) return null
  const num = (p: string, scale: number) =>
    p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p)
  const alpha = parts[3] !== undefined ? clamp(num(parts[3], 1), 0, 1) : 1
  if (fn[1]!.startsWith('rgb')) {
    const [r, g, b] = parts.slice(0, 3).map((p) => clamp(Math.round(num(p, 255)), 0, 255))
    if ([r, g, b].some((x) => Number.isNaN(x))) return null
    return { r: r!, g: g!, b: b!, a: alpha }
  }
  const h = parseFloat(parts[0]!)
  const s = parseFloat(parts[1]!)
  const l = parseFloat(parts[2]!)
  if ([h, s, l].some((x) => Number.isNaN(x))) return null
  return { ...hslToRgb({ h, s, l }), a: alpha }
}

export function isColor(input: string): boolean {
  return parseColor(input) !== null
}

const hex2 = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')

/** Lowercase #rrggbb (alpha dropped unless keepAlpha and a < 1). */
export function toHex(c: Rgb, keepAlpha = false): string {
  const base = `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`
  return keepAlpha && c.a < 1 ? base + hex2(c.a * 255) : base
}

/** Normalises any parseable colour to #rrggbb, or returns null. */
export function normalizeHex(input: string): string | null {
  const c = parseColor(input)
  return c ? toHex(c) : null
}

export function rgbToHsl({ r, g, b }: Pick<Rgb, 'r' | 'g' | 'b'>): Hsl {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
  }
  return { h, s: s * 100, l: l * 100 }
}

export function hslToRgb({ h, s, l }: Hsl): Omit<Rgb, 'a'> {
  const sn = clamp(s, 0, 100) / 100
  const ln = clamp(l, 0, 100) / 100
  const k = (n: number) => (n + (((h % 360) + 360) % 360) / 30) % 12
  const a = sn * Math.min(ln, 1 - ln)
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) }
}

/** WCAG relative luminance (0..1). */
export function luminance(c: Pick<Rgb, 'r' | 'g' | 'b'>): number {
  const ch = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b)
}

/** WCAG contrast ratio between two colours (1..21). Returns 1 if either can't be parsed. */
export function contrastRatio(a: string, b: string): number {
  const ca = parseColor(a)
  const cb = parseColor(b)
  if (!ca || !cb) return 1
  const la = luminance(ca)
  const lb = luminance(cb)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export type ContrastGrade = 'AAA' | 'AA' | 'AA large' | 'fail'

export function contrastGrade(ratio: number): ContrastGrade {
  if (ratio >= 7) return 'AAA'
  if (ratio >= 4.5) return 'AA'
  if (ratio >= 3) return 'AA large'
  return 'fail'
}

/** White or near-black, whichever reads better on `bg`. */
export function bestForeground(bg: string, dark = '#0a0a0b', light = '#ffffff'): string {
  return contrastRatio(bg, light) >= contrastRatio(bg, dark) ? light : dark
}

export function isDark(color: string): boolean {
  const c = parseColor(color)
  return c ? luminance(c) < 0.18 : false
}

/** Mixes `a` towards `b` by t (0..1) in sRGB; returns #rrggbb. */
export function mix(a: string, b: string, t: number): string {
  const ca = parseColor(a)
  const cb = parseColor(b)
  if (!ca || !cb) return a
  return toHex({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
    a: 1,
  })
}

/** Adjust lightness by delta points (-100..100). */
export function shiftLightness(color: string, delta: number): string {
  const c = parseColor(color)
  if (!c) return color
  const hsl = rgbToHsl(c)
  return toHex({ ...hslToRgb({ ...hsl, l: clamp(hsl.l + delta, 0, 100) }), a: 1 })
}

/** Saturation of a colour, 0..100 (0 for unparseable). */
export function saturation(color: string): number {
  const c = parseColor(color)
  if (!c) return 0
  const hsl = rgbToHsl(c)
  // Very light or very dark colours read as neutral even if technically saturated.
  if (hsl.l > 95 || hsl.l < 6) return 0
  return hsl.s
}

/** Hue distance in degrees (0..180). */
export function hueDistance(a: string, b: string): number {
  const ca = parseColor(a)
  const cb = parseColor(b)
  if (!ca || !cb) return 0
  const d = Math.abs(rgbToHsl(ca).h - rgbToHsl(cb).h) % 360
  return d > 180 ? 360 - d : d
}

/** Rough perceptual distance between two colours (0..~442). */
export function colorDistance(a: string, b: string): number {
  const ca = parseColor(a)
  const cb = parseColor(b)
  if (!ca || !cb) return Infinity
  const rm = (ca.r + cb.r) / 2
  const dr = ca.r - cb.r
  const dg = ca.g - cb.g
  const db = ca.b - cb.b
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / 3
}

/**
 * Nudges `fg` lighter or darker until it reaches `min` contrast against `bg`
 * (or gives up after 50 steps). Keeps hue and saturation.
 */
export function ensureContrast(fg: string, bg: string, min = 4.5): string {
  if (contrastRatio(fg, bg) >= min) return normalizeHex(fg) ?? fg
  const direction = isDark(bg) ? 2 : -2
  let c = normalizeHex(fg) ?? fg
  for (let i = 0; i < 50 && contrastRatio(c, bg) < min; i++) c = shiftLightness(c, direction)
  return contrastRatio(c, bg) >= min ? c : bestForeground(bg)
}
