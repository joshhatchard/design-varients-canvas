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
    blurb:
      'Runs the claude command on this computer with your own Claude login. Nothing goes through Variant.',
    helpUrl: 'https://github.com/anthropics/claude-code',
    helpLabel: 'Install Claude Code',
  },
  codex: {
    name: 'Codex',
    blurb: 'Runs the codex command on this computer with your own OpenAI login.',
    helpUrl: 'https://github.com/openai/codex',
    helpLabel: 'Install Codex',
  },
  anthropic: {
    name: 'Anthropic API key',
    blurb:
      'Calls the Anthropic API straight from the app with your key. Billed to your API account.',
    helpUrl: 'https://console.anthropic.com/settings/keys',
    helpLabel: 'Get a key',
  },
  mock: {
    name: 'Offline demo',
    blurb: 'Canned screens with no AI at all. Good for trying the app or working offline.',
  },
}
