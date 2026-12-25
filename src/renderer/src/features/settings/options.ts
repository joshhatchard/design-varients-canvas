import type { DevicePreset } from '@shared/types'
import { DEVICE_SIZES } from '@shared/types'

const DEVICE_LABELS: Record<DevicePreset, string> = {
  desktop: 'Desktop',
  laptop: 'Laptop',
  tablet: 'Tablet',
  mobile: 'Mobile',
}

export const DEVICE_OPTIONS = (Object.keys(DEVICE_SIZES) as DevicePreset[]).map((d) => ({
  value: d,
  label: `${DEVICE_LABELS[d]} · ${DEVICE_SIZES[d].width}×${DEVICE_SIZES[d].height}`,
}))

export const ANTHROPIC_MODELS = [
  { value: 'claude-opus-5-6', label: 'Claude Opus 5.6 (recommended)' },
  { value: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6' },
  { value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
  { value: 'claude-fable-5-2', label: 'Claude Fable 5.2' },
]

export interface EngineInfo {
  name: string
  blurb: string
  /** Where to get it, opened in the browser. */
  helpUrl?: string
  helpLabel?: string
}

export const ENGINE_INFO: Record<'claude-code' | 'codex' | 'anthropic' | 'mock', EngineInfo> = {
  'claude-code': {
    name: 'Claude Code',
    blurb: 'Uses your Claude subscription on this computer',
    helpUrl: 'https://github.com/anthropics/claude-code',
    helpLabel: 'Install',
  },
  codex: {
    name: 'Codex',
    blurb: 'Uses your ChatGPT plan through the Codex command-line tool',
    helpUrl: 'https://github.com/openai/codex',
    helpLabel: 'Install',
  },
  anthropic: {
    name: 'Anthropic API key',
    blurb: 'Pay per use with your own Anthropic key',
    helpUrl: 'https://console.anthropic.com/settings/keys',
    helpLabel: 'Get a key',
  },
  mock: {
    name: 'Offline demo',
    blurb: 'Sample screens with no AI, for trying Variant or working offline',
  },
}

/** Claude Code accepts model aliases; '' leaves the choice to the CLI. */
export const CLAUDE_CODE_MODELS = [
  { value: '', label: 'Default (recommended)' },
  { value: 'opus', label: 'Opus' },
  { value: 'sonnet', label: 'Sonnet' },
  { value: 'haiku', label: 'Haiku' },
]

export const TIMEOUT_OPTIONS = [
  { value: '60', label: '1 minute' },
  { value: '120', label: '2 minutes' },
  { value: '300', label: '5 minutes' },
  { value: '600', label: '10 minutes' },
  { value: '0', label: 'Never' },
]
