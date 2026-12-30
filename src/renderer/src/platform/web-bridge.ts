import type { DvBridge } from '@shared/bridge'
import type { AIProvider, AIStreamEvent, ProviderId } from '@shared/types/ai'
import type { ProjectSummary } from '@shared/types/project'
import { migrateProject, summarizeRaw } from '@shared/persistence/schema'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/types/settings'
import { createAnthropicProvider } from '@shared/ai/providers/anthropic'
import { createMockProvider } from '@shared/ai/providers/mock'
import { fallbackChain, runWithFallback, testProvider } from '@shared/ai/fallback'
import { trackRun, UsageLog, type UsageRecord } from '@shared/ai/usage'
import { idb } from './idb'
import { createKvTrash } from './trash'

/**
 * Browser implementation of the bridge. Local CLIs can't run in a browser, so
 * only the user's Anthropic API key and the offline mock provider exist here.
 */
export function createWebBridge(): DvBridge {
  let settings: AppSettings = structuredClone(DEFAULT_SETTINGS)
  const trash = createKvTrash(idb)
  const listeners = new Set<(e: AIStreamEvent) => void>()
  const runs = new Map<string, AbortController>()
  // Per-generation usage, kept in IndexedDB on this device.
  const usage: Promise<UsageLog> = idb
    .get<UsageRecord[]>('ai-usage')
    .catch(() => undefined)
    .then(
      (initial) =>
        new UsageLog(Array.isArray(initial) ? initial : [], {
          persist: (records) => void idb.set('ai-usage', records).catch(() => {}),
        }),
    )
  const providers: Partial<Record<ProviderId, AIProvider>> = {
    anthropic: createAnthropicProvider({
      getApiKey: () => settings.providers.anthropic.apiKey,
      defaultModel: () => settings.providers.anthropic.model,
      browser: true,
    }),
    mock: createMockProvider(),
  }
  const unavailable = (id: ProviderId) => ({
    id,
    label: id === 'claude-code' ? 'Claude Code' : 'Codex',
    available: false,
    detail: 'Local CLIs are available in the desktop app only.',
  })

  return {
    platform: 'web',
    os: 'web',
    projects: {
      async list() {
        const keys = (await idb.keys()).filter((k) => k.startsWith('project:'))
        const rows = await Promise.all(keys.map((k) => idb.get<unknown>(k)))
        return rows
          .map(summarizeRaw)
          .filter((p): p is ProjectSummary => !!p)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      },
      async load(id) {
        const raw = await idb.get<unknown>(`project:${id}`)
        // Same migrations and repair as the desktop store.
        return raw == null ? null : migrateProject(raw)
      },
      save: (p) => idb.set(`project:${p.id}`, p),
      delete: (id) => trash.trash(id),
      listTrash: () => trash.list(),
      restore: (trashId) => trash.restore(trashId),
      deleteForever: (trashId) => trash.deleteForever(trashId),
    },
    settings: {
      async load() {
        const s = await idb.get<AppSettings>('settings')
        settings = s
          ? {
              ...DEFAULT_SETTINGS,
              ...s,
              providers: { ...DEFAULT_SETTINGS.providers, ...s.providers },
            }
          : { ...structuredClone(DEFAULT_SETTINGS), provider: 'mock' }
        return settings
      },
      async save(s, libraryEntry) {
        settings = await idb.update<AppSettings>('settings', (stored) => {
          // Only an explicit upsert changes the shared library. The form's
          // settings snapshot may predate saves from another browser tab.
          const library = stored?.designSystemLibrary
          return {
            ...s,
            designSystemLibrary: libraryEntry
              ? [libraryEntry, ...(library ?? []).filter((entry) => entry.id !== libraryEntry.id)]
              : library,
          }
        })
      },
    },
    ai: {
      async detect() {
        return Promise.all(
          (['claude-code', 'codex', 'anthropic', 'mock'] as ProviderId[]).map((id) =>
            providers[id] ? providers[id]!.detect() : unavailable(id),
          ),
        )
      },
      async detectOne(id) {
        return providers[id] ? providers[id]!.detect() : unavailable(id)
      },
      async run(req) {
        const p = providers[req.provider]
        if (!p) throw new Error(`${req.provider} is only available in the desktop app`)
        const ac = new AbortController()
        runs.set(req.runId, ac)
        // Same fallback rule as the desktop registry: the fallback engine from
        // settings, if it exists in the browser, when the main one fails first.
        const ids = fallbackChain(
          req.provider,
          req.fallbackProviders ?? [settings.fallbackProvider],
        ).filter((id) => providers[id])
        const modelFor = (id: ProviderId) =>
          id === 'anthropic' ? settings.providers.anthropic.model : undefined
        const log = await usage
        try {
          return await trackRun(log, req, () =>
            runWithFallback({
              req,
              chain: ids.map((id, i) => ({
                provider: providers[id]!,
                model: i === 0 ? (req.model ?? modelFor(id)) : modelFor(id),
              })),
              emit: (e) => listeners.forEach((l) => l(e)),
              signal: ac.signal,
            }),
          )
        } finally {
          runs.delete(req.runId)
        }
      },
      async test(id) {
        const p = providers[id]
        if (!p)
          return { id, ok: false, errorKind: 'not-installed', message: unavailable(id).detail }
        return testProvider(p, {
          model: id === 'anthropic' ? settings.providers.anthropic.model : undefined,
        })
      },
      async usage() {
        return (await usage).summary()
      },
      async clearUsage() {
        ;(await usage).clear()
      },
      async cancel(runId) {
        runs.get(runId)?.abort()
      },
      onEvent(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
    files: {
      async saveAs(name, data, mime) {
        const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }))
        const a = document.createElement('a')
        a.href = url
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        return name
      },
      openText(extensions) {
        return new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = extensions.map((e) => (e.startsWith('.') ? e : `.${e}`)).join(',')
          input.onchange = async () => {
            const file = input.files?.[0]
            resolve(file ? { name: file.name, text: await file.text() } : null)
          }
          input.addEventListener('cancel', () => resolve(null))
          input.click()
        })
      },
      pickImages() {
        return new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'image/*'
          input.multiple = true
          input.onchange = async () => {
            const files = Array.from(input.files ?? [])
            resolve(
              await Promise.all(
                files.map(
                  (f) =>
                    new Promise<string>((r) => {
                      const fr = new FileReader()
                      fr.onload = () => r(String(fr.result))
                      fr.readAsDataURL(f)
                    }),
                ),
              ),
            )
          }
          input.click()
        })
      },
    },
    shell: {
      async openExternal(url) {
        window.open(url, '_blank', 'noopener')
      },
    },
  }
}
