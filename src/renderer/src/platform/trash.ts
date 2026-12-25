import { newProjectId } from '@shared/ids'
import { migrateProject, summarizeRaw } from '@shared/persistence/schema'
import type { Project, ProjectId, TrashedProjectSummary } from '@shared/types'

/**
 * Trash for the web build, on top of any key-value store (IndexedDB in the
 * app, a Map in tests). Mirrors the desktop FsStore: deleting a project moves
 * it to `trash:<id>-<time>`, the newest `limit` entries are kept.
 */
export interface KV {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
  keys(): Promise<string[]>
}

const TRASH_RE = /^trash:(prj_[0-9a-z]+)-(\d+)$/

export function createKvTrash(kv: KV, opts: { limit?: number; now?: () => number } = {}) {
  const limit = opts.limit ?? 30
  const now = opts.now ?? Date.now

  const entries = async () =>
    (await kv.keys())
      .map((key) => {
        const m = TRASH_RE.exec(key)
        return m ? { key, id: m[1] as ProjectId, deletedAt: Number(m[2]) } : null
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.deletedAt - a.deletedAt)

  return {
    /** Moves `project:<id>` to the trash. */
    async trash(id: ProjectId): Promise<void> {
      const raw = await kv.get<unknown>(`project:${id}`)
      if (raw != null) await kv.set(`trash:${id}-${now()}`, raw)
      await kv.del(`project:${id}`)
      const all = await entries()
      await Promise.all(all.slice(limit).map((e) => kv.del(e.key)))
    },

    async list(): Promise<TrashedProjectSummary[]> {
      const rows = await Promise.all(
        (await entries()).map(async (e): Promise<TrashedProjectSummary | null> => {
          const s = summarizeRaw(await kv.get<unknown>(e.key))
          return s
            ? {
                trashId: e.key,
                id: s.id,
                name: s.name,
                screenCount: s.screenCount,
                thumbnail: s.thumbnail,
                deletedAt: new Date(e.deletedAt).toISOString(),
              }
            : null
        }),
      )
      return rows.filter((r): r is TrashedProjectSummary => !!r)
    },

    async restore(trashId: string): Promise<Project | null> {
      if (!TRASH_RE.test(trashId)) return null
      const raw = await kv.get<unknown>(trashId)
      if (raw == null) return null
      let project = migrateProject(raw)
      if ((await kv.get(`project:${project.id}`)) != null)
        project = { ...project, id: newProjectId(), name: `${project.name} (restored)` }
      await kv.set(`project:${project.id}`, project)
      await kv.del(trashId)
      return project
    },

    async deleteForever(trashId: string): Promise<void> {
      if (TRASH_RE.test(trashId)) await kv.del(trashId)
    },
  }
}
