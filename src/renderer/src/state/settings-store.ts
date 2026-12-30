import { create } from 'zustand'
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type DesignSystem,
  type ProviderStatus,
} from '@shared/types'
import { getBridge } from '../platform'

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n)
    ? Math.min(max, Math.max(min, Math.round(n)))
    : fallback

/**
 * Fill in anything missing from stored settings (older files, new fields) and
 * keep numbers in range. Nested groups are merged one level deep so a new
 * field in, say, `canvas` gets its default instead of `undefined`.
 */
export function normalizeSettings(input: Partial<AppSettings> | null | undefined): AppSettings {
  const d = structuredClone(DEFAULT_SETTINGS)
  const s = input ?? {}
  const providers = s.providers ?? d.providers
  return {
    ...d,
    ...s,
    variantCount: clamp(s.variantCount, 1, 8, d.variantCount),
    maxConcurrency: clamp(s.maxConcurrency, 1, 8, d.maxConcurrency),
    providers: {
      'claude-code': { ...d.providers['claude-code'], ...providers['claude-code'] },
      codex: { ...d.providers.codex, ...providers.codex },
      anthropic: { ...d.providers.anthropic, ...providers.anthropic },
      mock: {},
    },
    canvas: {
      ...d.canvas,
      ...s.canvas,
      gridSize: clamp(s.canvas?.gridSize, 1, 64, d.canvas.gridSize),
    },
    export: { ...d.export, ...s.export },
    ui: { ...d.ui, ...s.ui },
    shortcuts: { ...s.shortcuts },
    generationTimeoutSec: clamp(s.generationTimeoutSec, 0, 3600, d.generationTimeoutSec ?? 300),
    // A fallback to the same engine is no fallback.
    fallbackProvider:
      s.fallbackProvider && s.fallbackProvider !== (s.provider ?? d.provider)
        ? s.fallbackProvider
        : undefined,
    telemetry: false,
  }
}

interface SettingsState {
  settings: AppSettings
  loaded: boolean
  providers: ProviderStatus[]
  load(): Promise<void>
  update(
    patch: Partial<AppSettings> | ((s: AppSettings) => AppSettings),
    libraryEntry?: DesignSystem,
  ): Promise<void>
  /** Back to defaults. Keeps the API key and onboarding state unless `everything`. */
  reset(options?: { everything?: boolean }): Promise<void>
  detectProviders(): Promise<ProviderStatus[]>
}

export const useSettings = create<SettingsState>()((set, get) => ({
  settings: structuredClone(DEFAULT_SETTINGS),
  loaded: false,
  providers: [],
  async load() {
    const settings = normalizeSettings(await getBridge().settings.load())
    set({ settings, loaded: true })
  },
  async update(patch, libraryEntry) {
    const next =
      typeof patch === 'function' ? patch(get().settings) : { ...get().settings, ...patch }
    set({ settings: next })
    if (libraryEntry) await getBridge().settings.save(next, libraryEntry)
    else await getBridge().settings.save(next)
  },
  async reset(options) {
    const prev = get().settings
    const next = structuredClone(DEFAULT_SETTINGS)
    if (prev.designSystemLibrary) next.designSystemLibrary = prev.designSystemLibrary
    if (!options?.everything) {
      next.providers.anthropic.apiKey = prev.providers.anthropic.apiKey
      next.onboardingCompleted = prev.onboardingCompleted
      next.provider = prev.provider
    }
    set({ settings: next })
    await getBridge().settings.save(next)
  },
  async detectProviders() {
    const providers = await getBridge().ai.detect()
    set({ providers })
    return providers
  },
}))
