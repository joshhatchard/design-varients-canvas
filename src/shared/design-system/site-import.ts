import type { DesignTokens } from '../types/design-system'
import {
  bestForeground,
  colorDistance,
  contrastRatio,
  ensureContrast,
  hueDistance,
  normalizeHex,
  saturation,
} from './color'
import { DEFAULT_TOKENS } from './defaults'
import { normalizeTokens, safeFamily, safeShadow } from './normalize'
import { paletteFrom } from './presets'

/**
 * Builds a design system from a website's HTML and CSS without a DOM (works in
 * main, renderer and tests). It reads CSS custom properties, body / heading /
 * button rules, theme-color, Google Fonts links, radii and shadows, then maps
 * what it finds onto the semantic token roles. Fetching is done elsewhere
 * (the renderer through the bridge); this is pure parsing.
 */

export interface SiteSource {
  url?: string
  html: string
  /** Text of linked stylesheets, already fetched. */
  css?: string[]
}

export interface SiteImportReport {
  /** Most used colours, most used first. */
  palette: string[]
  fonts: string[]
  /** Where each role came from, for the import summary. */
  roles: Partial<Record<'background' | 'foreground' | 'primary' | 'accent', string>>
  notes: string[]
}

export interface SiteImportResult {
  tokens: DesignTokens
  report: SiteImportReport
}

const GENERIC_FONTS = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'system-ui',
  '-apple-system',
  'blinkmacsystemfont',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'inherit',
  'initial',
  'unset',
  'segoe ui',
  'helvetica',
  'helvetica neue',
  'arial',
  'roboto',
  'apple color emoji',
  'segoe ui emoji',
  'var',
])

/** Families on Google Fonts that sites commonly use, so we can load them in screens. */
const KNOWN_GOOGLE = new Set(
  'inter,roboto,open sans,lato,montserrat,poppins,source sans 3,source sans pro,nunito,raleway,work sans,dm sans,manrope,plus jakarta sans,outfit,figtree,space grotesk,ibm plex sans,ibm plex mono,ibm plex serif,rubik,karla,mulish,playfair display,merriweather,lora,fraunces,dm serif display,cormorant garamond,libre baskerville,source serif 4,jetbrains mono,fira code,fira sans,space mono,geist,geist mono,sora,urbanist,lexend,archivo,barlow,bricolage grotesque,instrument sans,instrument serif,onest,noto sans,noto serif,pt serif,crimson pro,eb garamond,josefin sans,quicksand,fredoka,oswald,bebas neue,red hat display,red hat text'.split(
    ',',
  ),
)

const COLOR_RE = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi

interface Rule {
  selector: string
  decls: [string, string][]
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Flat rule list; @media/@supports wrappers are unwrapped, @keyframes and @font-face skipped. */
export function parseRules(css: string): Rule[] {
  const text = stripComments(css)
    .replace(/@(?:keyframes|font-face|-webkit-keyframes)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/gi, '')
    .replace(/@(?:media|supports|layer|container)[^{]*\{/gi, '')
  const rules: Rule[] = []
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1]!.trim()
    if (!selector || selector.startsWith('@')) continue
    const decls: [string, string][] = []
    for (const d of m[2]!.split(';')) {
      const i = d.indexOf(':')
      if (i < 0) continue
      decls.push([
        d.slice(0, i).trim().toLowerCase(),
        d
          .slice(i + 1)
          .replace(/!important/i, '')
          .trim(),
      ])
    }
    rules.push({ selector, decls })
  }
  return rules
}

/** Stylesheet hrefs in a page, resolved against its URL. */
export function extractStylesheetUrls(html: string, baseUrl?: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0]
    if (!/rel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) continue
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]
    if (!href || /fonts\.googleapis\.com/i.test(href)) continue
    try {
      out.push(baseUrl ? new URL(href, baseUrl).toString() : href)
    } catch {
      /* bad url */
    }
  }
  return [...new Set(out)]
}

function googleFamilies(html: string, css: string): string[] {
  const out = new Set<string>()
  const scan = `${html}\n${css}`
  for (const m of scan.matchAll(/fonts\.googleapis\.com\/css2?\?([^"')\s>]+)/gi)) {
    const q = m[1]!.replace(/&amp;/g, '&')
    for (const fam of q.matchAll(/family=([^&:]+)/g))
      out.add(decodeURIComponent(fam[1]!.replace(/\+/g, ' ')))
  }
  return [...out]
}

function firstFamily(value: string, vars: Map<string, string>): string | null {
  const resolved = resolveVar(value, vars)
  for (const part of resolved.split(',')) {
    const name = part.replace(/["']/g, '').trim()
    if (!name || GENERIC_FONTS.has(name.toLowerCase()) || name.startsWith('var(')) continue
    if (/^__|fallback/i.test(name)) continue
    return safeFamily(name)
  }
  return null
}

function resolveVar(value: string, vars: Map<string, string>, depth = 0): string {
  if (depth > 4) return value
  return value.replace(
    /var\(\s*(--[a-z0-9-_]+)\s*(?:,\s*([^)]*))?\)/gi,
    (_, name: string, fb?: string) => {
      const v = vars.get(name.toLowerCase())
      return v !== undefined ? resolveVar(v, vars, depth + 1) : (fb ?? '')
    },
  )
}

function toPx(v: string): number | null {
  const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(v.trim())
  if (!m) return null
  const n = parseFloat(m[1]!)
  return m[2] === 'rem' || m[2] === 'em' ? n * 16 : n
}

class Tally {
  private m = new Map<string, number>()
  add(key: string | null | undefined, w = 1) {
    if (!key) return
    this.m.set(key, (this.m.get(key) ?? 0) + w)
  }
  ranked(): string[] {
    return [...this.m.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k)
  }
  get size() {
    return this.m.size
  }
}

const isRootSel = (s: string) => /(^|,)\s*(html|body|:root)\s*(,|$)/i.test(s)
const isHeadingSel = (s: string) =>
  /(^|[\s,>])h[1-3]\b|\.(?:heading|title|display|h[1-3])\b/i.test(s)
const isActionSel = (s: string) =>
  /\bbutton\b|\.btn\b|\.button\b|\bbtn-primary|\.cta\b|\[type=.?submit/i.test(s)

function opaqueHex(v: string): string | null {
  const hex = normalizeHex(v)
  if (!hex) return null
  // Skip near-transparent colours (rgba(..., 0.1) overlays).
  const alpha = /rgba?\([^)]*[,/]\s*(0?\.\d+|0)\s*\)/.exec(v)?.[1]
  if (alpha !== undefined && parseFloat(alpha) < 0.6) return null
  if (/^#[0-9a-f]{8}$/i.test(v.trim()) && parseInt(v.trim().slice(7, 9), 16) < 153) return null
  return hex
}

export function importFromSite(
  src: SiteSource,
  base: DesignTokens = DEFAULT_TOKENS,
): SiteImportResult {
  const inlineCss = [...src.html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!)
  const styleAttrs = [...src.html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)]
    .map((m) => `[style]{${m[1]}}`)
    .join('\n')
  const allCss = [...(src.css ?? []), ...inlineCss, styleAttrs].join('\n')
  const rules = parseRules(allCss)
  const notes: string[] = []

  // 1. Custom properties (first :root definition wins, then any).
  const vars = new Map<string, string>()
  for (const r of [...rules].sort(
    (a, b) => Number(isRootSel(b.selector)) - Number(isRootSel(a.selector)),
  ))
    for (const [p, v] of r.decls) if (p.startsWith('--') && !vars.has(p)) vars.set(p, v)

  const varColor = (re: RegExp, not?: RegExp): string | null => {
    for (const [name, value] of vars) {
      if (!re.test(name) || (not && not.test(name))) continue
      const resolved = resolveVar(value, vars)
      const c =
        opaqueHex(resolved) ??
        // shadcn-style "222 47% 11%" channels
        (/^\d+(\.\d+)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%$/.test(resolved.trim())
          ? opaqueHex(`hsl(${resolved.trim()})`)
          : null)
      if (c) return c
    }
    return null
  }

  // 2. Declarations.
  const bg = new Tally()
  const text = new Tally()
  const action = new Tally()
  const border = new Tally()
  const all = new Tally()
  const bodyFonts = new Tally()
  const headingFonts = new Tally()
  const anyFonts = new Tally()
  const radii: number[] = []
  const shadows = new Tally()
  let bodyBg: string | null = null
  let bodyColor: string | null = null

  for (const r of rules) {
    const root = isRootSel(r.selector)
    const heading = isHeadingSel(r.selector)
    const act = isActionSel(r.selector)
    for (const [prop, raw] of r.decls) {
      if (prop.startsWith('--')) continue
      const value = resolveVar(raw, vars)
      if (prop === 'background' || prop === 'background-color') {
        const c = opaqueHex(value.match(COLOR_RE)?.[0] ?? '')
        if (!c) continue
        if (root && !bodyBg) bodyBg = c
        bg.add(c, root ? 5 : 1)
        if (act) action.add(c, 3)
        all.add(c)
      } else if (prop === 'color') {
        const c = opaqueHex(value.match(COLOR_RE)?.[0] ?? '')
        if (!c) continue
        if (root && !bodyColor) bodyColor = c
        text.add(c, root ? 5 : 1)
        all.add(c)
      } else if (prop.startsWith('border') && !prop.includes('radius')) {
        const c = opaqueHex(value.match(COLOR_RE)?.[0] ?? '')
        if (c) {
          border.add(c)
          all.add(c, 0.5)
        }
      } else if (prop === 'fill' || prop === 'outline-color') {
        const c = opaqueHex(value.match(COLOR_RE)?.[0] ?? '')
        if (c) all.add(c, 0.5)
      } else if (prop === 'font-family' || prop === 'font') {
        const fam = firstFamily(
          prop === 'font' ? value.replace(/^.*?\d+(?:px|rem|em|%)(?:\/\S+)?\s+/, '') : value,
          vars,
        )
        if (!fam) continue
        anyFonts.add(fam)
        if (root) bodyFonts.add(fam, 5)
        if (heading) headingFonts.add(fam, 3)
      } else if (prop === 'border-radius') {
        const px = toPx(value.split(/\s+/)[0] ?? '')
        if (px !== null && px >= 0 && px <= 64) radii.push(px)
      } else if (prop === 'box-shadow') {
        const s = safeShadow(value.replace(/\s+/g, ' '))
        if (s && s !== 'none' && !/inset/.test(s)) shadows.add(s)
      }
    }
  }

  const themeColor = opaqueHex(
    /<meta[^>]+name=["']theme-color["'][^>]*content=["']([^"']+)["']/i.exec(src.html)?.[1] ??
      /<meta[^>]+content=["']([^"']+)["'][^>]*name=["']theme-color["']/i.exec(src.html)?.[1] ??
      '',
  )

  // 3. Roles.
  const roles: SiteImportReport['roles'] = {}
  const varBg = varColor(/^--(?:color-)?(?:background|bg|page-bg|body-bg)$/)
  const background = varBg ?? bodyBg ?? bg.ranked()[0] ?? base.colors.background
  roles.background = varBg
    ? 'CSS variable'
    : bodyBg
      ? 'body style'
      : bg.size
        ? 'most used background'
        : 'default'

  const varFg = varColor(/^--(?:color-)?(?:foreground|fg|text|text-primary|body-color|body-text)$/)
  const textCandidates = [varFg, bodyColor, ...text.ranked()].filter(Boolean) as string[]
  const readable = textCandidates.find((c) => contrastRatio(c, background) >= 4.5)
  const foreground = readable ?? bestForeground(background)
  roles.foreground = readable
    ? readable === varFg
      ? 'CSS variable'
      : 'body text'
    : 'derived for contrast'

  const saturated = (list: string[]) =>
    list.filter((c) => saturation(c) > 25 && colorDistance(c, background) > 40)
  const varPrimary = varColor(
    /^--(?:color-)?(?:primary|brand|brand-primary|accent-primary|main)$/,
    /foreground|text|on-/,
  )
  const primary =
    varPrimary ?? saturated(action.ranked())[0] ?? themeColor ?? saturated(all.ranked())[0] ?? null
  roles.primary = !primary
    ? 'default'
    : primary === varPrimary
      ? 'CSS variable'
      : primary === themeColor
        ? 'theme-color'
        : action.ranked().includes(primary)
          ? 'button style'
          : 'most used colour'
  const primaryFinal = primary ?? base.colors.primary
  if (!primary) notes.push('No clear brand colour found, kept the current primary.')

  const varAccent = varColor(/^--(?:color-)?(?:accent|secondary|highlight)$/, /foreground|text|on-/)
  const accent =
    (varAccent && hueDistance(varAccent, primaryFinal) > 20 ? varAccent : null) ??
    saturated(all.ranked()).find((c) => c !== primaryFinal && hueDistance(c, primaryFinal) > 30) ??
    null
  roles.accent = accent
    ? accent === varAccent
      ? 'CSS variable'
      : 'second brand colour'
    : 'derived'

  const surface =
    varColor(
      /^--(?:color-)?(?:surface|card|panel|muted-bg|background-secondary|bg-secondary)$/,
      /foreground|text/,
    ) ??
    bg.ranked().find((c) => c !== background && colorDistance(c, background) < 45) ??
    undefined

  const colors = paletteFrom({
    background,
    foreground,
    primary: primaryFinal,
    accent: accent ?? base.colors.accent,
    surface,
  })
  const varBorder = varColor(/^--(?:color-)?(?:border|line|divider|outline)$/)
  const borderColor = varBorder ?? border.ranked().find((c) => colorDistance(c, background) < 90)
  if (borderColor) colors.border = borderColor
  colors['muted-foreground'] = ensureContrast(colors['muted-foreground'], background, 4.5)

  // 4. Fonts.
  const google = googleFamilies(src.html, allCss)
  const pick = (t: Tally) => t.ranked()[0] ?? null
  const sansName = pick(bodyFonts) ?? pick(anyFonts) ?? google[0] ?? null
  const displayName = pick(headingFonts) ?? google.find((g) => g !== sansName) ?? sansName
  const monoName = anyFonts.ranked().find((f) => /mono|code|courier/i.test(f)) ?? null
  const asFont = (name: string | null, fallback: DesignTokens['typography']['fonts']['sans']) => {
    if (!name) return fallback
    const isGoogle =
      google.some((g) => g.toLowerCase() === name.toLowerCase()) ||
      KNOWN_GOOGLE.has(name.toLowerCase())
    return {
      family: name,
      ...(isGoogle ? { googleFont: name } : {}),
      weights: [400, 500, 600, 700],
    }
  }
  if (sansName && !asFont(sansName, base.typography.fonts.sans).googleFont)
    notes.push(
      `${sansName} isn't on Google Fonts, so screens fall back to a system font unless it's installed.`,
    )

  // 5. Radius.
  let radius = base.radius
  const nonPill = radii.filter((r) => r < 40)
  if (nonPill.length) {
    const sorted = [...nonPill].sort((a, b) => a - b)
    const md = sorted[Math.floor(sorted.length / 2)]!
    const r = (n: number) => `${Math.round(n)}px`
    radius =
      md === 0
        ? { sm: '0px', md: '0px', lg: '0px', xl: '0px', full: '9999px' }
        : { sm: r(md * 0.6), md: r(md), lg: r(md * 1.4), xl: r(md * 2), full: '9999px' }
  }

  // 6. Shadows, smallest blur first.
  const blur = (s: string) => {
    const nums = s.match(/-?\d*\.?\d+px/g)?.map((n) => Math.abs(parseFloat(n))) ?? []
    return nums[2] ?? nums[1] ?? 0
  }
  const sh = shadows
    .ranked()
    .slice(0, 6)
    .sort((a, b) => blur(a) - blur(b))
  const shadowTokens =
    sh.length >= 3
      ? { sm: sh[0]!, md: sh[Math.floor(sh.length / 2)]!, lg: sh[sh.length - 1]! }
      : sh.length
        ? { ...base.shadows, md: sh[0]! }
        : base.shadows

  const tokens = normalizeTokens(
    {
      ...base,
      colors,
      darkColors: undefined,
      typography: {
        ...base.typography,
        fonts: {
          sans: asFont(sansName, base.typography.fonts.sans),
          display: asFont(displayName, base.typography.fonts.display),
          mono: asFont(monoName, base.typography.fonts.mono),
        },
      },
      radius,
      shadows: shadowTokens,
    },
    base,
  )
  delete tokens.darkColors

  if (!rules.length) notes.push('No CSS was readable, so most values are defaults.')
  return {
    tokens,
    report: {
      palette: all.ranked().slice(0, 12),
      fonts: [...new Set([sansName, displayName, monoName].filter(Boolean) as string[])],
      roles,
      notes,
    },
  }
}
