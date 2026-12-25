import { newDesignSystemId, nowIso } from '../ids'
import type { DesignBrief, DesignSystem, DesignTokens } from '../types/design-system'
import { DEFAULT_COMPONENTS } from './components'

/** Neutral, modern starting point (used until the interview produces a system). */
export const DEFAULT_TOKENS: DesignTokens = {
  colors: {
    background: '#ffffff',
    foreground: '#0a0a0b',
    surface: '#f6f6f7',
    'surface-foreground': '#0a0a0b',
    primary: '#4f46e5',
    'primary-foreground': '#ffffff',
    secondary: '#eef0f3',
    'secondary-foreground': '#18181b',
    muted: '#f4f4f5',
    'muted-foreground': '#71717a',
    accent: '#f59e0b',
    'accent-foreground': '#1c1917',
    border: '#e4e4e7',
    ring: '#6366f1',
    destructive: '#dc2626',
    'destructive-foreground': '#ffffff',
    success: '#16a34a',
    warning: '#d97706',
  },
  typography: {
    fonts: {
      sans: { family: 'Inter', googleFont: 'Inter', weights: [400, 500, 600, 700] },
      display: { family: 'Inter', googleFont: 'Inter', weights: [600, 700, 800] },
      mono: { family: 'JetBrains Mono', googleFont: 'JetBrains Mono', weights: [400, 500] },
    },
    baseSize: 16,
    scaleRatio: 1.25,
    lineHeight: 1.5,
    headingTracking: -0.02,
  },
  radius: { sm: '6px', md: '10px', lg: '14px', xl: '20px', full: '9999px' },
  spacing: { unit: 4, density: 'comfortable' },
  shadows: {
    sm: '0 1px 2px rgb(0 0 0 / 0.06)',
    md: '0 4px 12px rgb(0 0 0 / 0.08)',
    lg: '0 16px 40px rgb(0 0 0 / 0.12)',
  },
  components: DEFAULT_COMPONENTS,
}

export const EMPTY_BRIEF: DesignBrief = {
  productName: '',
  productDescription: '',
  audience: '',
  personality: [],
  references: [],
  avoid: [],
  answers: {},
}

export function createDesignSystem(name = 'Untitled system'): DesignSystem {
  return {
    id: newDesignSystemId(),
    name,
    tokens: structuredClone(DEFAULT_TOKENS),
    brief: structuredClone(EMPTY_BRIEF),
    guidelines: [],
    variantGroups: [],
    updatedAt: nowIso(),
  }
}
