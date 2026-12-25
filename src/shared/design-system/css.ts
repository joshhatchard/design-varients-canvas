import type { DesignTokens, TokenSection } from '../types/design-system'
import { componentsToCss } from './components'

/**
 * Turns tokens into the CSS injected into every screen iframe:
 *  - a Tailwind v4 `@theme` block (consumed by @tailwindcss/browser), so
 *    utilities like bg-primary, font-display, rounded-lg, shadow-md exist;
 *  - Google Fonts imports for fonts that declare `googleFont`;
 *  - `@utility ds-*` component recipes (see components.ts).
 */
export function typeScale(base: number, ratio: number): Record<string, string> {
  const steps = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl']
  const baseIndex = 2
  return Object.fromEntries(
    steps.map((name, i) => [name, `${(base * Math.pow(ratio, i - baseIndex)).toFixed(2)}px`]),
  )
}

export function googleFontsUrl(tokens: DesignTokens): string | null {
  const fonts = Object.values(tokens.typography.fonts).filter((f) => f.googleFont)
  if (fonts.length === 0) return null
  const uniq = new Map<string, Set<number>>()
  for (const f of fonts) {
    const set = uniq.get(f.googleFont!) ?? new Set<number>()
    ;(f.weights ?? [400, 700]).forEach((w) => set.add(w))
    uniq.set(f.googleFont!, set)
  }
  const families = [...uniq.entries()]
    .map(
      ([name, w]) =>
        `family=${encodeURIComponent(name)}:wght@${[...w].sort((a, b) => a - b).join(';')}`,
    )
    .join('&')
  return `https://fonts.googleapis.com/css2?${families}&display=swap`
}

const fontStack = (family: string, fallback: string) => `"${family}", ${fallback}`

export function tokensToThemeCss(tokens: DesignTokens): string {
  const lines: string[] = ['@theme {']
  for (const [name, value] of Object.entries(tokens.colors))
    lines.push(`  --color-${name}: ${value};`)
  const { fonts, baseSize, scaleRatio, lineHeight, headingTracking } = tokens.typography
  lines.push(
    `  --font-sans: ${fontStack(fonts.sans.family, 'ui-sans-serif, system-ui, sans-serif')};`,
  )
  lines.push(
    `  --font-display: ${fontStack(fonts.display.family, 'ui-sans-serif, system-ui, sans-serif')};`,
  )
  lines.push(`  --font-mono: ${fontStack(fonts.mono.family, 'ui-monospace, monospace')};`)
  for (const [step, size] of Object.entries(typeScale(baseSize, scaleRatio)))
    lines.push(`  --text-${step}: ${size};`)
  lines.push(`  --tracking-heading: ${headingTracking}em;`)
  lines.push(`  --leading-body: ${lineHeight};`)
  lines.push(`  --spacing: ${tokens.spacing.unit / 16}rem;`)
  for (const [k, v] of Object.entries(tokens.radius)) lines.push(`  --radius-${k}: ${v};`)
  for (const [k, v] of Object.entries(tokens.shadows)) lines.push(`  --shadow-${k}: ${v};`)
  lines.push('}')
  if (tokens.darkColors && Object.keys(tokens.darkColors).length) {
    lines.push('.dark {')
    for (const [name, value] of Object.entries(tokens.darkColors))
      lines.push(`  --color-${name}: ${value};`)
    lines.push('}')
  }
  const components = componentsToCss(tokens)
  if (components) lines.push(components)
  lines.push(
    'html, body { background: var(--color-background); color: var(--color-foreground); font-family: var(--font-sans); line-height: var(--leading-body); }',
  )
  return lines.join('\n')
}

/** Merge just one section of `from` onto `base` (for section-level system variants). */
export function mergeSection(
  base: DesignTokens,
  from: DesignTokens,
  section: TokenSection,
): DesignTokens {
  const next = structuredClone(base)
  ;(next as unknown as Record<string, unknown>)[section] = structuredClone(from[section])
  if (section === 'colors' && from.darkColors) next.darkColors = structuredClone(from.darkColors)
  return next
}
