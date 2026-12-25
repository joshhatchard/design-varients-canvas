import type { ComponentStyles, DesignTokens } from '../types/design-system'

/**
 * Component recipes. Each recipe is a list of Tailwind token utilities and is
 * compiled into an `@utility ds-*` class inside every screen's theme, so
 * screens that use `ds-btn` or `ds-card` restyle when the recipe changes.
 *
 * `@apply` with an unknown class makes Tailwind throw, which would unstyle
 * every screen. So recipes go through a strict allow-list grammar
 * (`sanitizeClassList`) before they are emitted; unknown classes are dropped.
 */

export const COMPONENT_CLASSES: Record<keyof ComponentStyles, string> = {
  buttonPrimary: 'ds-btn',
  buttonSecondary: 'ds-btn-secondary',
  buttonGhost: 'ds-btn-ghost',
  input: 'ds-input',
  card: 'ds-card',
  badge: 'ds-badge',
  navLink: 'ds-nav-link',
}

export const COMPONENT_LABELS: Record<keyof ComponentStyles, string> = {
  buttonPrimary: 'Primary button',
  buttonSecondary: 'Secondary button',
  buttonGhost: 'Ghost button',
  input: 'Input',
  card: 'Card',
  badge: 'Badge',
  navLink: 'Nav link',
}

export const COMPONENT_KEYS = Object.keys(COMPONENT_CLASSES) as (keyof ComponentStyles)[]

export const DEFAULT_COMPONENTS: ComponentStyles = {
  buttonPrimary:
    'inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90',
  buttonSecondary:
    'inline-flex items-center justify-center gap-2 rounded-md border border-border bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80',
  buttonGhost:
    'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted',
  input:
    'w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring',
  card: 'rounded-lg border border-border bg-surface p-6 text-surface-foreground shadow-sm',
  badge:
    'inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground',
  navLink: 'text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
}

const VARIANT =
  '(?:hover|focus|focus-visible|focus-within|active|disabled|group-hover|dark|sm|md|lg|xl|placeholder|first|last|odd|even):'
const NUM = '(?:\\d{1,2}(?:\\.5)?|px)'
const SPACING_PREFIX =
  '(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y|w|h|min-h|min-w|max-h|size)'
const TEXT_SIZES = '(?:xs|sm|base|lg|xl|[2-7]xl)'

const STATIC = new Set(
  [
    'block inline-block inline inline-flex flex grid hidden contents',
    'items-start items-center items-end items-baseline items-stretch',
    'justify-start justify-center justify-end justify-between justify-around',
    'self-start self-center self-end self-stretch',
    'flex-1 flex-auto flex-none flex-col flex-row flex-wrap shrink-0 grow',
    'w-full w-fit w-auto h-full h-fit h-auto min-w-0 max-w-full',
    'text-left text-center text-right',
    'uppercase lowercase capitalize normal-case italic not-italic underline no-underline line-through',
    'truncate whitespace-nowrap break-words select-none cursor-pointer cursor-default pointer-events-none',
    'transition transition-colors transition-all transition-shadow transition-opacity transition-transform',
    'ease-in ease-out ease-in-out ease-linear',
    'outline-none outline appearance-none overflow-hidden relative sr-only',
    'border-solid border-dashed border-none',
    'antialiased tabular-nums',
  ]
    .join(' ')
    .split(/\s+/),
)

function patterns(colors: string[]): RegExp[] {
  const color = `(?:${colors.map((c) => c.replace(/[^a-z0-9-]/gi, '')).join('|')}|transparent|current|white|black)`
  const alpha = '(?:/(?:\\d{1,2}|100))?'
  return [
    new RegExp(`^${SPACING_PREFIX}-${NUM}$`),
    new RegExp(
      `^(?:bg|text|border|border-t|border-b|border-l|border-r|ring|ring-offset|outline|divide|fill|stroke|decoration|from|via|to|accent|caret)-${color}${alpha}$`,
    ),
    new RegExp(`^text-${TEXT_SIZES}$`),
    /^font-(?:sans|display|mono|thin|light|normal|medium|semibold|bold|extrabold|black)$/,
    /^rounded(?:-(?:t|b|l|r|tl|tr|bl|br|s|e))?(?:-(?:none|sm|md|lg|xl|full))?$/,
    /^shadow(?:-(?:none|sm|md|lg))?$/,
    /^border(?:-(?:t|b|l|r|x|y))?(?:-(?:0|2|4|8))?$/,
    /^ring(?:-(?:0|1|2|4|8))?$/,
    /^ring-offset-(?:0|1|2|4|8)$/,
    /^outline-(?:0|1|2|4|8)$/,
    /^outline-offset-(?:0|1|2|4|8)$/,
    /^opacity-(?:0|5|10|20|25|30|40|50|60|70|75|80|90|95|100)$/,
    /^duration-(?:75|100|150|200|300|500|700|1000)$/,
    /^tracking-(?:tighter|tight|normal|wide|wider|widest|\[var\(--tracking-heading\)\])$/,
    /^leading-(?:none|tight|snug|normal|relaxed|loose|[3-9]|10|\[var\(--leading-body\)\])$/,
    /^backdrop-blur(?:-(?:sm|md|lg))?$/,
  ]
}

export interface SanitizedClasses {
  valid: string[]
  dropped: string[]
}

/**
 * Keeps only utilities from the allow-list grammar (with at most two variants,
 * colours limited to the token colour names). Everything else is dropped.
 */
export function sanitizeClassList(list: string, colorNames: string[]): SanitizedClasses {
  const pats = patterns(colorNames)
  const valid: string[] = []
  const dropped: string[] = []
  const variantRe = new RegExp(`^(?:${VARIANT}){0,2}`)
  for (const cls of list.split(/\s+/).filter(Boolean)) {
    const prefix = variantRe.exec(cls)?.[0] ?? ''
    const base = cls.slice(prefix.length)
    const ok = base.length > 0 && (STATIC.has(base) || pats.some((p) => p.test(base)))
    if (!ok) dropped.push(cls)
    else if (!valid.includes(cls)) valid.push(cls)
  }
  return { valid, dropped }
}

/** Fills missing recipes with defaults and strips unknown classes from all of them. */
export function sanitizeComponents(
  components: Partial<ComponentStyles> | undefined,
  colorNames: string[],
): ComponentStyles {
  const out = {} as ComponentStyles
  for (const key of COMPONENT_KEYS) {
    const raw = typeof components?.[key] === 'string' ? components[key] : DEFAULT_COMPONENTS[key]
    const { valid } = sanitizeClassList(raw!, colorNames)
    out[key] = valid.length ? valid.join(' ') : DEFAULT_COMPONENTS[key]
  }
  return out
}

/** `@utility ds-*` blocks for the theme stylesheet (always sanitised). */
export function componentsToCss(tokens: DesignTokens): string {
  const comps = sanitizeComponents(tokens.components, Object.keys(tokens.colors))
  return COMPONENT_KEYS.map((key) => {
    const { valid } = sanitizeClassList(comps[key], Object.keys(tokens.colors))
    return valid.length
      ? `@utility ${COMPONENT_CLASSES[key]} {\n  @apply ${valid.join(' ')};\n}`
      : ''
  })
    .filter(Boolean)
    .join('\n')
}
