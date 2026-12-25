import type { DevicePreset } from './screen'
import type { ProviderId } from './ai'

export type ThemePreference = 'dark' | 'light' | 'system'
export type InterviewDepth = 'off' | 'quick' | 'standard' | 'deep'

export interface ProviderSettings {
  'claude-code': { binaryPath?: string; model?: string; extraArgs?: string[] }
  codex: { binaryPath?: string; model?: string; extraArgs?: string[] }
  anthropic: { apiKey?: string; model: string }
  mock: Record<string, never>
}

export interface AppSettings {
  /** How many variants each generation produces (1..8). */
  variantCount: number
  provider: ProviderId
  /**
   * Engine to switch to when the main one fails before answering (not
   * installed, signed out, usage limit, outage). Unset means no fallback.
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
  }
  export: { format: 'react-tailwind' | 'html' }
  autosave: boolean
  /** Send anonymous nothing: no telemetry exists. Kept for clarity in the UI. */
  telemetry: false
}

export const DEFAULT_SETTINGS: AppSettings = {
  variantCount: 3,
  provider: 'claude-code',
  providers: {
    'claude-code': {},
    codex: {},
    anthropic: { model: 'claude-sonnet-5-6' },
    mock: {},
  },
  maxConcurrency: 3,
  theme: 'dark',
  interviewDepth: 'standard',
  defaultDevice: 'desktop',
  canvas: { showGrid: true, snapToGrid: true, gridSize: 8, scrollToZoom: false },
  export: { format: 'react-tailwind' },
  autosave: true,
  telemetry: false,
}
