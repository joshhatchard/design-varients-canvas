import type { DvBridge } from '@shared/bridge'
import { createMockProvider } from '@shared/ai/providers/mock'
import type { AIStreamEvent, AppSettings, ProviderId, ProviderStatus } from '@shared/types'
import { DEFAULT_SETTINGS } from '@shared/types'

/** In-memory bridge for tests: mock AI only, other engines report "not set up". */
export function createFakeBridge(
  overrides: {
    settings?: Partial<AppSettings>
    statuses?: Partial<Record<ProviderId, Partial<ProviderStatus>>>
  } = {},
): DvBridge & { saved: AppSettings[] } {
  const mock = createMockProvider()
  let settings: AppSettings = { ...structuredClone(DEFAULT_SETTINGS), ...overrides.settings }
  const saved: AppSettings[] = []
  const listeners = new Set<(e: AIStreamEvent) => void>()
  const status = async (id: ProviderId): Promise<ProviderStatus> => {
    const base: ProviderStatus =
      id === 'mock'
        ? await mock.detect()
        : { id, label: id, available: false, detail: `${id} is not installed.` }
    return { ...base, ...overrides.statuses?.[id] }
  }
  return {
    saved,
    platform: 'desktop',
    os: 'mac',
    projects: {
      list: async () => [],
      load: async () => null,
      save: async () => {},
      delete: async () => {},
      listTrash: async () => [],
      restore: async () => null,
      deleteForever: async () => {},
    },
    settings: {
      load: async () => settings,
      save: async (s) => {
        settings = s
        saved.push(s)
      },
    },
    ai: {
      detect: () =>
        Promise.all((['claude-code', 'codex', 'anthropic', 'mock'] as const).map(status)),
      detectOne: status,
      run: (req) => {
        if (req.provider !== 'mock') return Promise.reject(new Error('Engine failed to start'))
        return mock.run(req, (e) => listeners.forEach((l) => l(e)), new AbortController().signal)
      },
      cancel: async () => {},
      onEvent: (l) => {
        listeners.add(l)
        return () => listeners.delete(l)
      },
    },
    files: { saveAs: async (name) => name, pickImages: async () => [], openText: async () => null },
    shell: { openExternal: async () => {} },
  }
}
