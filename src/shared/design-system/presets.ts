import type { ColorTokens, DesignTokens } from '../types/design-system'
import { bestForeground, ensureContrast, mix } from './color'
import { DEFAULT_COMPONENTS } from './components'
import { DEFAULT_TOKENS } from './defaults'
import { normalizeTokens } from './normalize'

export interface DesignSystemPreset {
  id: string
  name: string
  description: string
  tokens: DesignTokens
}

/**
 * Builds a full colour set from a few brand decisions, deriving surfaces,
 * borders and foregrounds so every pair passes contrast.
 */
export function paletteFrom(p: {
  background: string
  foreground: string
  primary: string
  accent: string
  surface?: string
  secondary?: string
}): ColorTokens {
  const surface = p.surface ?? mix(p.background, p.foreground, 0.04)
  const secondary = p.secondary ?? mix(p.background, p.foreground, 0.07)
  const muted = mix(p.background, p.foreground, 0.05)
  return {
    background: p.background,
    foreground: p.foreground,
    surface,
    'surface-foreground': p.foreground,
    primary: p.primary,
    'primary-foreground': bestForeground(p.primary),
    secondary,
    'secondary-foreground': p.foreground,
    muted,
    // Readable on both the page and surfaces.
    'muted-foreground': ensureContrast(
      ensureContrast(mix(p.foreground, p.background, 0.45), p.background, 4.5),
      surface,
      4.5,
    ),
    accent: p.accent,
    'accent-foreground': bestForeground(p.accent),
    border: mix(p.background, p.foreground, 0.12),
    ring: p.primary,
    destructive: '#dc2626',
    'destructive-foreground': '#ffffff',
    success: '#16a34a',
    warning: '#d97706',
  }
}

const font = (family: string, weights = [400, 500, 600, 700]) => ({
  family,
  googleFont: family,
  weights,
})

const preset = (
  id: string,
  name: string,
  description: string,
  override: Partial<DesignTokens>,
): DesignSystemPreset => ({
  id,
  name,
  description,
  tokens: normalizeTokens(
    {
      ...structuredClone(DEFAULT_TOKENS),
      ...override,
      typography: { ...DEFAULT_TOKENS.typography, ...override.typography },
      components: { ...DEFAULT_COMPONENTS, ...override.components },
    },
    DEFAULT_TOKENS,
  ),
})

export const PRESETS: DesignSystemPreset[] = [
  preset('neutral', 'Neutral', 'Clean, modern SaaS default with an indigo accent.', {}),
  preset('midnight', 'Midnight', 'Dark UI, electric blue, soft glow. Feels like a pro tool.', {
    colors: paletteFrom({
      background: '#0b0d12',
      foreground: '#e8eaf0',
      primary: '#3b82f6',
      accent: '#22d3ee',
      surface: '#141821',
    }),
    shadows: {
      sm: '0 1px 2px rgb(0 0 0 / 0.4)',
      md: '0 8px 24px rgb(0 0 0 / 0.45)',
      lg: '0 24px 60px rgb(0 0 0 / 0.55)',
    },
    typography: {
      ...DEFAULT_TOKENS.typography,
      fonts: {
        sans: font('Inter'),
        display: font('Space Grotesk', [500, 600, 700]),
        mono: font('JetBrains Mono', [400, 500]),
      },
    },
  }),
  preset('editorial', 'Editorial', 'Serif headlines, warm paper, generous reading rhythm.', {
    colors: paletteFrom({
      background: '#fbf8f3',
      foreground: '#1f1b16',
      primary: '#9a3412',
      accent: '#1e3a8a',
    }),
    typography: {
      fonts: {
        sans: font('Source Serif 4', [400, 600]),
        display: font('Playfair Display', [600, 700, 800]),
        mono: font('IBM Plex Mono', [400, 500]),
      },
      baseSize: 18,
      scaleRatio: 1.333,
      lineHeight: 1.65,
      headingTracking: -0.01,
    },
    radius: { sm: '2px', md: '4px', lg: '6px', xl: '8px', full: '9999px' },
    spacing: { unit: 4, density: 'spacious' },
    shadows: {
      sm: 'none',
      md: '0 1px 0 rgb(0 0 0 / 0.08)',
      lg: '0 8px 24px rgb(0 0 0 / 0.08)',
    },
  }),
  preset('playful', 'Playful', 'Bright colours, big round corners, bouncy and friendly.', {
    colors: paletteFrom({
      background: '#fffaf2',
      foreground: '#2b1a3d',
      primary: '#7c3aed',
      accent: '#fb7185',
      surface: '#fff1dc',
    }),
    typography: {
      ...DEFAULT_TOKENS.typography,
      fonts: {
        sans: font('Nunito', [400, 600, 700, 800]),
        display: font('Fredoka', [500, 600, 700]),
        mono: font('JetBrains Mono', [400, 500]),
      },
      headingTracking: 0,
    },
    radius: { sm: '10px', md: '16px', lg: '24px', xl: '32px', full: '9999px' },
    components: {
      ...DEFAULT_COMPONENTS,
      buttonPrimary:
        'inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground shadow-md transition-transform hover:bg-primary/90',
      card: 'rounded-xl bg-surface p-6 text-surface-foreground shadow-md',
    },
  }),
  preset('brutalist', 'Brutalist', 'Square corners, hard borders, mono type, no shadows.', {
    colors: paletteFrom({
      background: '#ffffff',
      foreground: '#000000',
      primary: '#000000',
      accent: '#ffe600',
      surface: '#f2f2f2',
    }),
    typography: {
      fonts: {
        sans: font('Space Mono', [400, 700]),
        display: font('Archivo Black', [400]),
        mono: font('Space Mono', [400, 700]),
      },
      baseSize: 16,
      scaleRatio: 1.414,
      lineHeight: 1.45,
      headingTracking: -0.03,
    },
    radius: { sm: '0px', md: '0px', lg: '0px', xl: '0px', full: '0px' },
    shadows: {
      sm: '2px 2px 0 rgb(0 0 0)',
      md: '4px 4px 0 rgb(0 0 0)',
      lg: '8px 8px 0 rgb(0 0 0)',
    },
    components: {
      ...DEFAULT_COMPONENTS,
      buttonPrimary:
        'inline-flex items-center justify-center gap-2 border-2 border-foreground bg-primary px-5 py-2 text-sm font-bold uppercase text-primary-foreground shadow-md',
      card: 'border-2 border-foreground bg-background p-6 shadow-md',
      input:
        'w-full border-2 border-foreground bg-background px-3 py-2 text-sm focus:outline-none focus:bg-accent',
    },
  }),
  preset('trust', 'Trust', 'Crisp fintech feel: deep blue, tight type, quiet surfaces.', {
    colors: paletteFrom({
      background: '#ffffff',
      foreground: '#0f172a',
      primary: '#1d4ed8',
      accent: '#10b981',
      surface: '#f8fafc',
    }),
    typography: {
      ...DEFAULT_TOKENS.typography,
      fonts: {
        sans: font('IBM Plex Sans'),
        display: font('IBM Plex Sans', [500, 600, 700]),
        mono: font('IBM Plex Mono', [400, 500]),
      },
      scaleRatio: 1.2,
    },
    radius: { sm: '4px', md: '6px', lg: '8px', xl: '12px', full: '9999px' },
    spacing: { unit: 4, density: 'compact' },
  }),
  preset('earthy', 'Earthy', 'Warm clay and sage, soft corners, calm and natural.', {
    colors: paletteFrom({
      background: '#f6f1ea',
      foreground: '#2f2a24',
      primary: '#b45f3c',
      accent: '#6b8f71',
      surface: '#efe6da',
    }),
    typography: {
      ...DEFAULT_TOKENS.typography,
      fonts: {
        sans: font('DM Sans'),
        display: font('Fraunces', [500, 600, 700]),
        mono: font('DM Mono', [400, 500]),
      },
      lineHeight: 1.6,
    },
    radius: { sm: '8px', md: '12px', lg: '18px', xl: '26px', full: '9999px' },
    shadows: {
      sm: '0 1px 2px rgb(60 40 20 / 0.06)',
      md: '0 6px 16px rgb(60 40 20 / 0.08)',
      lg: '0 18px 40px rgb(60 40 20 / 0.12)',
    },
  }),
  preset('luxe', 'Luxe', 'Black and gold, refined serif, lots of air.', {
    colors: paletteFrom({
      background: '#0d0d0d',
      foreground: '#f5f1e8',
      primary: '#c9a227',
      accent: '#e7dcc4',
      surface: '#171717',
    }),
    typography: {
      fonts: {
        sans: font('Manrope', [400, 500, 600]),
        display: font('Cormorant Garamond', [500, 600, 700]),
        mono: font('JetBrains Mono', [400]),
      },
      baseSize: 16,
      scaleRatio: 1.414,
      lineHeight: 1.6,
      headingTracking: 0.01,
    },
    radius: { sm: '0px', md: '2px', lg: '4px', xl: '6px', full: '9999px' },
    spacing: { unit: 4, density: 'spacious' },
    shadows: { sm: 'none', md: '0 10px 30px rgb(0 0 0 / 0.5)', lg: '0 30px 80px rgb(0 0 0 / 0.6)' },
  }),
]

export function getPreset(id: string): DesignSystemPreset | undefined {
  return PRESETS.find((p) => p.id === id)
}
