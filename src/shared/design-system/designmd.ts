import type { DesignSystem, DesignTokens } from '../types/design-system'
import { contrastRatio } from './color'
import { COMPONENT_CLASSES, COMPONENT_KEYS, COMPONENT_LABELS } from './components'
import { typeScale } from './css'
import { DEFAULT_TOKENS } from './defaults'
import { normalizeTokens, safeColor, safeFamily, safeLength } from './normalize'

/**
 * DESIGN.md: a readable design-system document (the format Stitch, Bolt and
 * UX Pilot use) with a machine-readable token block at the end, so a file we
 * export imports back losslessly. Import also reads hand-written DESIGN.md
 * files: colour lines, font lines and the base size.
 */

export const COLOR_USE: Record<string, string> = {
  background: 'Page background',
  foreground: 'Body text on background',
  surface: 'Cards, panels, raised areas',
  'surface-foreground': 'Text on surface',
  primary: 'Main actions, links, focus',
  'primary-foreground': 'Text and icons on primary',
  secondary: 'Secondary actions, subtle fills',
  'secondary-foreground': 'Text on secondary',
  muted: 'Quiet backgrounds, disabled fills',
  'muted-foreground': 'Secondary text, captions, placeholders',
  accent: 'Highlights, badges, emphasis',
  'accent-foreground': 'Text on accent',
  border: 'Dividers, input and card borders',
  ring: 'Focus rings',
  destructive: 'Errors, destructive actions',
  'destructive-foreground': 'Text on destructive',
  success: 'Success states',
  warning: 'Warnings',
}

const TOKEN_FENCE = 'json design-tokens'

function fontLine(label: string, f: { family: string; weights?: number[] }): string {
  return `- **${label}:** ${f.family}${f.weights?.length ? ` (weights ${f.weights.join(', ')})` : ''}`
}

export function exportDesignMd(ds: DesignSystem): string {
  const t = ds.tokens
  const b = ds.brief
  const out: string[] = []
  out.push(`# ${ds.name || 'Design system'}`, '')
  out.push(
    '> Exported from Variant. Screens use Tailwind v4 utilities bound to these tokens (`bg-primary`, `text-muted-foreground`, `rounded-lg`, `shadow-md`, `font-display`) and the `ds-*` component classes below.',
    '',
  )

  const overview = [
    b.productName &&
      `- **Product:** ${b.productName}${b.productDescription ? `: ${b.productDescription}` : ''}`,
    b.audience && `- **Audience:** ${b.audience}`,
    b.personality.length && `- **Personality:** ${b.personality.join(', ')}`,
    b.references.length && `- **References:** ${b.references.join(', ')}`,
    b.avoid.length && `- **Avoid:** ${b.avoid.join(', ')}`,
    `- **Density:** ${t.spacing.density}`,
  ].filter(Boolean)
  out.push('## Overview', '', ...(overview as string[]), '')

  out.push('## Colors', '', '| Token | Value | Use |', '|---|---|---|')
  for (const [name, value] of Object.entries(t.colors))
    out.push(`| \`${name}\` | ${value} | ${COLOR_USE[name] ?? 'Custom colour'} |`)
  if (t.darkColors && Object.keys(t.darkColors).length) {
    out.push('', '### Dark mode overrides', '', '| Token | Value |', '|---|---|')
    for (const [name, value] of Object.entries(t.darkColors)) out.push(`| \`${name}\` | ${value} |`)
  }
  const pairs = (['foreground', 'primary', 'secondary', 'accent', 'destructive'] as const)
    .map((k) => {
      const bg = k === 'foreground' ? t.colors.background : t.colors[k]
      const fg = k === 'foreground' ? t.colors.foreground : t.colors[`${k}-foreground`]
      return fg && bg
        ? `${k === 'foreground' ? 'text on background' : `on ${k}`} ${contrastRatio(fg, bg).toFixed(1)}:1`
        : ''
    })
    .filter(Boolean)
  out.push('', `Contrast: ${pairs.join(', ')}.`, '')

  const ty = t.typography
  out.push(
    '## Typography',
    '',
    fontLine('Sans (body)', ty.fonts.sans),
    fontLine('Display (headings)', ty.fonts.display),
    fontLine('Mono', ty.fonts.mono),
    `- **Base size:** ${ty.baseSize}px, scale ratio ${ty.scaleRatio}, line height ${ty.lineHeight}, heading tracking ${ty.headingTracking}em`,
    '',
    '| Step | Size |',
    '|---|---|',
    ...Object.entries(typeScale(ty.baseSize, ty.scaleRatio)).map(
      ([k, v]) => `| \`text-${k}\` | ${v} |`,
    ),
    '',
  )

  out.push(
    '## Spacing',
    '',
    `- **Unit:** ${t.spacing.unit}px (so \`p-4\` = ${t.spacing.unit * 4}px)`,
    `- **Density:** ${t.spacing.density}`,
    '',
  )
  out.push(
    '## Radius',
    '',
    ...Object.entries(t.radius).map(([k, v]) => `- \`rounded-${k}\`: ${v}`),
    '',
  )
  out.push(
    '## Elevation',
    '',
    ...Object.entries(t.shadows).map(([k, v]) => `- \`shadow-${k}\`: ${v}`),
    '',
  )
  if (t.components) {
    out.push('## Components', '')
    for (const key of COMPONENT_KEYS)
      out.push(
        `- **${COMPONENT_LABELS[key]}** (\`${COMPONENT_CLASSES[key]}\`): \`${t.components[key]}\``,
      )
    out.push('')
  }
  if (ds.guidelines.length) {
    out.push('## Guidelines', '', ...ds.guidelines.map((g) => `- ${g.text}`), '')
  }
  out.push(
    '## Tokens',
    '',
    'Machine-readable tokens. Keep this block to re-import the system exactly.',
    '',
    '```' + TOKEN_FENCE,
    JSON.stringify(t, null, 2),
    '```',
    '',
  )
  return out.join('\n')
}

export interface DesignMdImport {
  tokens: DesignTokens
  name?: string
  guidelines: string[]
  /** 'tokens' when the machine-readable block was found, 'markdown' when parsed from prose. */
  source: 'tokens' | 'markdown'
  /** Colour names found when parsing prose (for the import summary). */
  found: string[]
}

function sectionOf(md: string, heading: RegExp): string {
  const lines = md.split('\n')
  const start = lines.findIndex((l) => /^#{1,3}\s/.test(l) && heading.test(l))
  if (start < 0) return ''
  const level = /^(#+)/.exec(lines[start]!)![1]!.length
  const end = lines.findIndex((l, i) => i > start && new RegExp(`^#{1,${level}}\\s`).test(l))
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n')
}

const ALIASES: Record<string, string> = {
  bg: 'background',
  text: 'foreground',
  fg: 'foreground',
  'on-primary': 'primary-foreground',
  'on-secondary': 'secondary-foreground',
  'on-accent': 'accent-foreground',
  'on-surface': 'surface-foreground',
  brand: 'primary',
  error: 'destructive',
  danger: 'destructive',
  outline: 'border',
  card: 'surface',
  'text-secondary': 'muted-foreground',
  'text-muted': 'muted-foreground',
}

export function importDesignMd(md: string, base: DesignTokens = DEFAULT_TOKENS): DesignMdImport {
  const name = /^#\s+(.+)$/m.exec(md)?.[1]?.trim()
  const guidelines = sectionOf(md, /guidelines|do'?s|rules/i)
    .split('\n')
    .map((l) => /^\s*[-*]\s+(.+)$/.exec(l)?.[1]?.trim())
    .filter((x): x is string => !!x)

  const fence = new RegExp('```(?:' + TOKEN_FENCE + '|json)\\s*\\n([\\s\\S]*?)```', 'g')
  for (const m of md.matchAll(fence)) {
    try {
      const json = JSON.parse(m[1]!)
      const tokens = json && typeof json === 'object' && 'colors' in json ? json : json?.tokens
      if (tokens && typeof tokens === 'object' && 'colors' in tokens)
        return {
          tokens: normalizeTokens(tokens, base),
          name,
          guidelines,
          source: 'tokens',
          found: [],
        }
    } catch {
      /* not a token block */
    }
  }

  // Prose: "| `primary` | #4f46e5 |", "- Primary: #4f46e5", "primary — #4f46e5".
  const colors: Record<string, string> = {}
  const colorText = sectionOf(md, /colou?rs?|palette/i) || md
  for (const line of colorText.split('\n')) {
    const value = /(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\))/i.exec(line)?.[1]
    if (!value) continue
    const label = line
      .slice(0, line.indexOf(value))
      .replace(/[|`*_:>-]+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/^-|-$/g, '')
    const key = ALIASES[label] ?? label
    const c = safeColor(value)
    if (c && key && /^[a-z][a-z0-9-]{0,31}$/.test(key)) colors[key] = c
  }

  const typo = sectionOf(md, /typograph|fonts?|type/i)
  const fontFor = (re: RegExp) => {
    const m = re.exec(typo)
    const family = m ? safeFamily(m[1]!.replace(/\(.*$/, '').trim()) : null
    return family ? { family, googleFont: family } : undefined
  }
  const sans = fontFor(/(?:sans|body)[^:\n]*:\**\s*([^\n,(]+)/i)
  const display = fontFor(/(?:display|heading|headline)s?[^:\n]*:\**\s*([^\n,(]+)/i)
  const mono = fontFor(/(?:mono|code)[^:\n]*:\**\s*([^\n,(]+)/i)
  const baseSize = /base(?:\s+size)?[^0-9\n]*(\d{2})\s*px/i.exec(typo)?.[1]

  const radiusText = sectionOf(md, /radius|corners|shape/i)
  const radius: Record<string, string> = {}
  for (const k of ['sm', 'md', 'lg', 'xl']) {
    const v = new RegExp(`\\b${k}\\b[^0-9\\n]*(\\d+(?:\\.\\d+)?(?:px|rem))`, 'i').exec(
      radiusText,
    )?.[1]
    const len = v ? safeLength(v) : null
    if (len) radius[k] = len
  }

  const tokens = normalizeTokens(
    {
      ...base,
      colors: { ...base.colors, ...colors },
      typography: {
        ...base.typography,
        fonts: {
          sans: sans ?? base.typography.fonts.sans,
          display: display ?? sans ?? base.typography.fonts.display,
          mono: mono ?? base.typography.fonts.mono,
        },
        baseSize: baseSize ? Number(baseSize) : base.typography.baseSize,
      },
      radius: { ...base.radius, ...radius },
    },
    base,
  )
  return { tokens, name, guidelines, source: 'markdown', found: Object.keys(colors) }
}
