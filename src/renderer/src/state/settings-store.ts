import { create } from 'zustand'
import { DEFAULT_SETTINGS, type AppSettings, type ProviderStatus } from '@shared/types'
import { getBridge } from '../platform'

interface SettingsState {
  settings: AppSettings
  loaded: boolean
  providers: ProviderStatus[]
  load(): Promise<void>
  update(patch: Partial<AppSettings> | ((s: AppSettings) => AppSettings)): Promise<void>
  detectProviders(): Promise<ProviderStatus[]>
}

export const useSettings = create<SettingsState>()((set, get) => ({
  settings: structuredClone(DEFAULT_SETTINGS),
  loaded: false,
  providers: [],
  async load() {
    const settings = await getBridge().settings.load()
    set({ settings, loaded: true })
  },
  async update(patch) {
    const next =
      typeof patch === 'function' ? patch(get().settings) : { ...get().settings, ...patch }
    set({ settings: next })
    await getBridge().settings.save(next)
  },
  async detectProviders() {
    const providers = await getBridge().ai.detect()
    set({ providers })
    return providers
  },
}))
