import type { DesignTokens } from '../types/design-system'

/**
 * Keeping generated markup on the design system.
 *
 * Screens may only style with semantic token utilities (bg-primary,
 * text-muted-foreground, rounded-lg, font-display, shadow-md). A hard-coded
 * colour or font breaks "change a token, every screen follows". This module
 * builds the allowed vocabulary for prompts and finds violations in output so
 * the engine can ask for a repair.
 */

/** Tailwind utility prefixes that take a colour. Longest first so `ring-offset` wins over `ring`. */
const COLOR_PREFIXES = [
  'ring-offset',
  'inset-shadow',
  'inset-ring',
  'placeholder',
  'decoration',
  'outline',
  'divide',
  'border-x',
  'border-y',
  'border-t',
  'border-r',
  'border-b',
  'border-l',
  'border-s',
  'border-e',
  'border',
  'shadow',
  'stroke',
  'accent',
  'caret',
  'fill',
  'ring',
  'text',
  'from',
  'via',
  'bg',
  'to',
]

/** Tailwind's built-in palette. Any of these in a class is a hard-coded colour. */
const PALETTE = [
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'mauve',
  'olive',
  'mist',
  'taupe',
]

/** Colour keywords that are fine anywhere: they don't pick a hue. */
const NEUTRAL_KEYWORDS = new Set(['transparent', 'current', 'inherit', 'none'])

const COLOR_FN = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\(/i

export function semanticColorNames(tokens: DesignTokens): string[] {
  return Object.keys(tokens.colors)
}

/** Prompt text listing exactly which utilities the model may use. */
export function tokenRulesText(tokens: DesignTokens): string {
  const colors = semanticColorNames(tokens)
  const fg = colors.filter((c) => c.endsWith('foreground') || c === 'foreground')
  const fills = colors.filter((c) => !fg.includes(c))
  return `Design-system rules (strict):
- Colours: ONLY these token names, with any colour utility (bg-, text-, border-, ring-, fill-, stroke-, from-/via-/to-, divide-, outline-, shadow-) and optional opacity like bg-primary/10:
  surfaces/fills: ${fills.join(', ')}
  text on them: ${fg.join(', ')}
  Pair each fill with its foreground (bg-primary + text-primary-foreground).
- Never use Tailwind's palette (blue-500, gray-100, slate-900...), white, black, hex, rgb(), hsl(), oklch() or arbitrary colour values like bg-[#fff]. transparent and current are fine.
- Fonts: font-sans, font-display, font-mono only. Never font-['...'] or inline font-family.
- Radius: rounded-sm, rounded-md, rounded-lg, rounded-xl, rounded-full (plus side variants like rounded-t-lg).
- Shadows: shadow-sm, shadow-md, shadow-lg.
- Display headings use tracking-[var(--tracking-heading)].
- Spacing, sizing, layout, typography scale (text-sm..text-6xl), opacity and gradients-with-tokens are free to use.
- No inline style attributes for colour or font. No <style> tags.`
}

function classAttrs(html: string): string[] {
  const out: string[] = []
  const re = /\sclass(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)')/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) out.push(m[1] ?? m[2] ?? '')
  return out
}

function styleAttrs(html: string): string[] {
  const out: string[] = []
  const re = /\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) out.push(m[1] ?? m[2] ?? '')
  return out
}

/** Strip variant prefixes (hover:, md:, dark:, group-hover:, [&>*]:) and important markers. */
function baseUtility(cls: string): string {
  let depth = 0
  let cut = 0
  for (let i = 0; i < cls.length; i++) {
    const ch = cls[i]
    if (ch === '[') depth++
    else if (ch === ']') depth--
    else if (ch === ':' && depth === 0) cut = i + 1
  }
  return cls.slice(cut).replace(/^!|!$/g, '').replace(/^-/, '')
}

/** If `util` is a colour utility, return its colour value (without opacity), else null. */
function colorValue(util: string): string | null {
  for (const p of COLOR_PREFIXES) {
    if (util.startsWith(p + '-')) {
      const value = util.slice(p.length + 1)
      return value.replace(/\/(\d+|\[[^\]]+\])$/, '')
    }
  }
  return null
}

const PALETTE_RE = new RegExp(`^(?:${PALETTE.join('|')})-\\d{2,3}$`)

/**
 * Find design-system violations in markup. Returns short human-readable
 * descriptions, deduplicated, e.g. `bg-blue-500 (palette colour)`.
 */
export function findTokenViolations(html: string, tokens: DesignTokens): string[] {
  const allowed = new Set(semanticColorNames(tokens))
  const found = new Set<string>()

  for (const attr of classAttrs(html)) {
    for (const raw of attr.split(/\s+/).filter(Boolean)) {
      const util = baseUtility(raw)
      if (/^font-\[/.test(util)) {
        found.add(`${raw} (arbitrary font)`)
        continue
      }
      const value = colorValue(util)
      if (value === null) {
        if (/^\[(?:color|background|background-color|border-color|fill|stroke):/.test(util))
          found.add(`${raw} (arbitrary colour)`)
        continue
      }
      if (allowed.has(value) || NEUTRAL_KEYWORDS.has(value)) continue
      if (value === 'white' || value === 'black') found.add(`${raw} (use a token, not ${value})`)
      else if (PALETTE_RE.test(value)) found.add(`${raw} (palette colour)`)
      else if (value.startsWith('[') && COLOR_FN.test(value)) found.add(`${raw} (arbitrary colour)`)
      else if (value.startsWith('[') && /var\(--color-([\w-]+)\)/.test(value)) {
        const name = /var\(--color-([\w-]+)\)/.exec(value)![1]!
        if (!allowed.has(name)) found.add(`${raw} (unknown token ${name})`)
      }
      // Anything else (text-sm, border-2, shadow-md, ring-1, bg-gradient-to-r,
      // bg-cover, text-center...) is not a colour.
    }
  }

  for (const style of styleAttrs(html)) {
    if (
      /(?:^|;)\s*(?:color|background(?:-color)?|border(?:-color)?|fill|stroke)\s*:/i.test(style) &&
      COLOR_FN.test(style)
    )
      found.add(`style="${style.trim().slice(0, 40)}" (inline colour)`)
    if (/font-family\s*:/i.test(style)) found.add(`style font-family (inline font)`)
  }

  if (/<style\b/i.test(html)) found.add('<style> tag')

  return [...found]
}
