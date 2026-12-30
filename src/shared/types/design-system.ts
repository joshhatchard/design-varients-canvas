import type { DesignSystemId, IsoDate, VariantGroupId } from './ids'

/**
 * Design tokens. Rendered into every screen iframe as CSS variables inside a
 * Tailwind v4 `@theme` block, so generated markup uses semantic utilities
 * (`bg-primary`, `text-muted-foreground`, `rounded-lg`, `font-display`,
 * `shadow-md`) and a token change restyles every screen without regenerating.
 */
export interface ColorTokens {
  background: string
  foreground: string
  surface: string
  'surface-foreground': string
  primary: string
  'primary-foreground': string
  secondary: string
  'secondary-foreground': string
  muted: string
  'muted-foreground': string
  accent: string
  'accent-foreground': string
  border: string
  ring: string
  destructive: string
  'destructive-foreground': string
  success: string
  warning: string
  /** Extra named colours the user or AI adds (brand-2, chart-1, ...). */
  [extra: string]: string
}

export interface FontToken {
  family: string
  /** Google Fonts family name, if it should be loaded from fonts.googleapis.com. */
  googleFont?: string
  weights?: number[]
}

export interface TypographyTokens {
  fonts: { sans: FontToken; display: FontToken; mono: FontToken }
  /** Base size in px; the scale derives text-xs..text-6xl from it. */
  baseSize: number
  /** Ratio between steps of the type scale (1.125 .. 1.5). */
  scaleRatio: number
  /** Default line height for body text. */
  lineHeight: number
  /** Letter spacing for display headings, in em. */
  headingTracking: number
}

export interface RadiusTokens {
  sm: string
  md: string
  lg: string
  xl: string
  full: string
}

export interface SpacingTokens {
  /** Tailwind spacing unit in px (Tailwind default is 4). */
  unit: number
  /** Overall density, used in prompts to steer generation. */
  density: 'compact' | 'comfortable' | 'spacious'
}

export interface ShadowTokens {
  sm: string
  md: string
  lg: string
}

/**
 * Component recipes: Tailwind class lists (token utilities only) compiled into
 * `@utility ds-*` classes in every screen, so screens that use `ds-btn`,
 * `ds-card` etc. restyle when the recipe changes.
 */
export interface ComponentStyles {
  /** `ds-btn` */
  buttonPrimary: string
  /** `ds-btn-secondary` */
  buttonSecondary: string
  /** `ds-btn-ghost` */
  buttonGhost: string
  /** `ds-input` */
  input: string
  /** `ds-card` */
  card: string
  /** `ds-badge` */
  badge: string
  /** `ds-nav-link` */
  navLink: string
}

export interface DesignTokens {
  colors: ColorTokens
  /** Optional dark-mode colour overrides, applied under `.dark`. */
  darkColors?: Partial<ColorTokens>
  typography: TypographyTokens
  radius: RadiusTokens
  spacing: SpacingTokens
  shadows: ShadowTokens
  /** Optional component recipes (added by the design-system workstream; older projects lack it). */
  components?: ComponentStyles
}

/** The parts of a design system that can be varied independently. */
export type TokenSection = 'colors' | 'typography' | 'radius' | 'spacing' | 'shadows' | 'components'

/** Answers from the design-system interview; fed to every generation prompt. */
export interface DesignBrief {
  productName: string
  productDescription: string
  audience: string
  /** Adjectives like "calm", "playful", "premium". */
  personality: string[]
  /** References the user likes (sites, apps, styles). */
  references: string[]
  /** Things to avoid. */
  avoid: string[]
  /** Free-form extra answers keyed by question id. */
  answers: Record<string, string>
}

/** Free-text rules the AI must follow (e.g. "buttons are always pill shaped"). */
export interface DesignGuideline {
  id: string
  text: string
}

/** A saved version of the design system, recorded for rollback. */
export interface DesignSystemVersion {
  id: string
  label: string
  source: 'initial' | 'preset' | 'variant' | 'prompt' | 'import' | 'restore' | 'manual'
  /** Sections that differ from the version before it. */
  sections: TokenSection[]
  tokens: DesignTokens
  /** Missing in versions saved before guidelines were tracked. */
  guidelines?: DesignGuideline[]
  createdAt: IsoDate
}

export interface DesignSystem {
  id: DesignSystemId
  name: string
  tokens: DesignTokens
  brief: DesignBrief
  guidelines: DesignGuideline[]
  /** Open and past variant groups for the whole system or one section. */
  variantGroups: DesignSystemVariantGroup[]
  /** Applied versions, oldest first (design-system workstream; older projects lack it). */
  history?: DesignSystemVersion[]
  updatedAt: IsoDate
}

export type DesignSystemScope = { kind: 'all' } | { kind: 'section'; section: TokenSection }

export interface DesignSystemCandidate {
  id: string
  label: string
  /** A full token set for scope 'all', or just the varied section merged over current tokens. */
  tokens: DesignTokens
  rationale?: string
}

export interface DesignSystemVariantGroup {
  id: VariantGroupId
  scope: DesignSystemScope
  prompt: string
  candidates: DesignSystemCandidate[]
  status: 'generating' | 'open' | 'resolved' | 'error'
  chosenCandidateId?: string
  error?: string
  createdAt: IsoDate
}
