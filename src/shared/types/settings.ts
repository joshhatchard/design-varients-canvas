import type { DesignSystem } from './design-system'
import type { DevicePreset } from './screen'
import type { ProviderId } from './ai'

export type ThemePreference = 'dark' | 'light' | 'system'
export type AccentColor = 'blue' | 'violet' | 'green' | 'orange' | 'yellow' | 'pink'
export type InterviewDepth = 'off' | 'quick' | 'standard' | 'deep'

/** Candidate visual styles for the app chrome while one is chosen (DESIGN.md). */
export type UIStyle = 'classic' | 'linear' | 'techy' | 'balanced'

export interface ProviderSettings {
  'claude-code': { binaryPath?: string; model?: string; extraArgs?: string[] }
  codex: { binaryPath?: string; model?: string; extraArgs?: string[] }
  anthropic: { apiKey?: string; model: string }
  mock: Record<string, never>
}

export interface ExportSettings {
  format: 'react-tailwind' | 'html'
  /** Also write the design tokens (theme CSS + tokens.json) into the export. */
  includeDesignTokens?: boolean
  /** File names for exported screens: LandingPage.tsx or landing-page.tsx. */
  fileNaming?: 'pascal' | 'kebab'
}

export interface AppSettings {
  /** Reusable design systems saved independently of projects. */
  designSystemLibrary?: DesignSystem[]
  /** How many variants each generation produces (1..8). */
  variantCount: number
  provider: ProviderId
  /**
   * Engine to retry with when the main one hits a usage limit or can't run
   * (e.g. Claude Code first, then the API key). Undefined = no fallback.
   */
  fallbackProvider?: ProviderId
  providers: ProviderSettings
  /** Max parallel AI runs (each variant can be its own run). */
  maxConcurrency: number
  theme: ThemePreference
  interviewDepth: InterviewDepth
  defaultDevice: DevicePreset
  canvas: {
    showGrid: boolean
    snapToGrid: boolean
    gridSize: number
    /** Zoom with plain scroll (Figma style) vs. pinch / ctrl+scroll only. */
    scrollToZoom: boolean
    /** Pattern behind the frames. */
    background?: 'dots' | 'grid' | 'none'
    /** Page and variant names above frames. */
    showFrameLabels?: boolean
  }
  export: ExportSettings
  autosave: boolean
  /** Set once the first-run onboarding is finished or skipped. */
  onboardingCompleted?: boolean
  /**
   * User overrides for keyboard shortcuts: command id -> binding such as
   * "mod+shift+k" ("mod" is Cmd on macOS, Ctrl elsewhere). Missing ids use the
   * default from renderer/src/features/settings/shortcuts.ts.
   */
  shortcuts?: Record<string, string>
  /** App chrome preferences. */
  ui?: {
    /** Attach panels to the window edges instead of floating them (Figma UI3 "dock"). */
    dockPanels?: boolean
    /** Turn off non-essential animation. */
    reduceMotion?: boolean
    /** Accent used for selection, focus rings and primary buttons. */
    accent?: AccentColor
    /** Row heights in panels and menus. */
    density?: 'compact' | 'comfortable'
    /** The app's visual style (DESIGN.md). Techy is the default; Classic is the original Figma-like look. */
    style?: UIStyle
  }
  /** Stop a generation that runs longer than this, in seconds (0 = never). */
  generationTimeoutSec?: number
  /**
   * 'quality' (default): a planning step first, then each variant at the
   * engine's default reasoning effort. 'fast': no planning step (fixed,
   * distinct directions) and low effort, for quicker drafts.
   */
  generationSpeed?: 'quality' | 'fast'
  /** Send anonymous nothing: no telemetry exists. Kept for clarity in the UI. */
  telemetry: false
}

export const DEFAULT_SETTINGS: AppSettings = {
  variantCount: 3,
  provider: 'claude-code',
  providers: {
    'claude-code': {},
    codex: {},
    anthropic: { model: 'claude-opus-5-6' },
    mock: {},
  },
  maxConcurrency: 3,
  theme: 'dark',
  interviewDepth: 'standard',
  defaultDevice: 'desktop',
  canvas: {
    showGrid: true,
    snapToGrid: true,
    gridSize: 8,
    scrollToZoom: false,
    background: 'dots',
    showFrameLabels: true,
  },
  export: { format: 'react-tailwind', includeDesignTokens: true, fileNaming: 'pascal' },
  autosave: true,
  onboardingCompleted: false,
  shortcuts: {},
  ui: {
    dockPanels: false,
    reduceMotion: false,
    accent: 'blue',
    density: 'compact',
    style: 'techy',
  },
  generationTimeoutSec: 300,
  telemetry: false,
}
