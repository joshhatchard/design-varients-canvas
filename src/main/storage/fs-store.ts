import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Project, ProjectSummary, TrashedProjectSummary } from '@shared/types/project'
import { newProjectId } from '@shared/ids'
import type { ProjectId } from '@shared/types/ids'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/types/settings'
import { migrateProject, ProjectLoadError, summarizeRaw } from '@shared/persistence/schema'

/**
 * JSON-file storage under the app's userData dir:
 *   <root>/projects/<id>.json       one file per project (atomic write via rename)
 *   <root>/projects/<id>.bak.json   last good copy, refreshed at most every `backupEveryMs`
 *   <root>/trash/<id>-<time>.json   deleted projects (newest `trashLimit` kept)
 *   <root>/settings.json
 *
 * Every load runs the project through migrateProject() (schema upgrades and
 * repair of interrupted generations). If the main file is unreadable, the
 * backup is used instead. Writes to one file are serialised so two quick
 * autosaves can't interleave.
 */
export interface FsStoreOptions {
  /** Minimum gap between backup refreshes. Default 10 minutes. */
  backupEveryMs?: number
  /** Deleted projects kept in trash. Default 30. */
  trashLimit?: number
  now?: () => number
}

const ID_RE = /^prj_[0-9a-z]+$/

export class FsStore {
  private queues = new Map<string, Promise<unknown>>()
  private seq = 0
  private backupEveryMs: number
  private trashLimit: number
  private now: () => number

  constructor(
    private root: string,
    opts: FsStoreOptions = {},
  ) {
    this.backupEveryMs = opts.backupEveryMs ?? 10 * 60_000
    this.trashLimit = opts.trashLimit ?? 30
    this.now = opts.now ?? Date.now
  }

  private get projectsDir() {
    return join(this.root, 'projects')
  }
  private get trashDir() {
    return join(this.root, 'trash')
  }
  private projectPath(id: string) {
    return join(this.projectsDir, `${id}.json`)
  }
  private backupPath(id: string) {
    return join(this.projectsDir, `${id}.bak.json`)
  }

  private assertId(id: string) {
    if (!ID_RE.test(id)) throw new Error('Invalid project id')
  }

  /** Runs `fn` after any earlier write to the same key has finished. */
  private serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(key) ?? Promise.resolve()
    const next = prev.catch(() => undefined).then(fn)
    this.queues.set(key, next)
    void next
      .catch(() => undefined)
      .finally(() => {
        if (this.queues.get(key) === next) this.queues.delete(key)
      })
    return next
  }

  private async atomicWrite(path: string, data: string) {
    const tmp = `${path}.${process.pid}.${++this.seq}.tmp`
    await writeFile(tmp, data, 'utf8')
    // Windows can briefly refuse the rename while another process (antivirus,
    // indexer) has the target open.
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(tmp, path)
        return
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code
        if (attempt >= 4 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) {
          await rm(tmp, { force: true })
          throw e
        }
        await new Promise((r) => setTimeout(r, 50 * (attempt + 1)))
      }
    }
  }

  private async readJson(path: string): Promise<unknown> {
    return JSON.parse(await readFile(path, 'utf8'))
  }

  async listProjects(): Promise<ProjectSummary[]> {
    await mkdir(this.projectsDir, { recursive: true })
    const files = (await readdir(this.projectsDir)).filter(
      (f) => f.endsWith('.json') && !f.endsWith('.bak.json'),
    )
    const rows = await Promise.all(
      files.map(async (f): Promise<ProjectSummary | null> => {
        const id = f.slice(0, -'.json'.length)
        try {
          return summarizeRaw(await this.readJson(join(this.projectsDir, f)))
        } catch {
          // Main file unreadable: list it from the backup so it can still be opened.
          try {
            return summarizeRaw(await this.readJson(this.backupPath(id)))
          } catch {
            return null
          }
        }
      }),
    )
    return rows
      .filter((r): r is ProjectSummary => !!r)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async loadProject(id: ProjectId): Promise<Project | null> {
    if (!ID_RE.test(id)) return null
    for (const path of [this.projectPath(id), this.backupPath(id)]) {
      let raw: unknown
      try {
        raw = await this.readJson(path)
      } catch {
        continue
      }
      try {
        return migrateProject(raw)
      } catch (e) {
        // A file too new for this app throws rather than quietly opening an older backup.
        if (e instanceof ProjectLoadError && e.code === 'too-new') throw e
      }
    }
    return null
  }

  async saveProject(project: Project): Promise<void> {
    this.assertId(project.id)
    const data = JSON.stringify(project)
    // Enqueue before any await so saves land in call order.
    await this.serial(project.id, async () => {
      await mkdir(this.projectsDir, { recursive: true })
      await this.maybeBackup(project.id)
      await this.atomicWrite(this.projectPath(project.id), data)
    })
  }

  /** Copies the current file to the backup if the backup is missing or old. */
  private async maybeBackup(id: string) {
    let bakAge = Infinity
    try {
      bakAge = this.now() - (await stat(this.backupPath(id))).mtimeMs
    } catch {
      /* no backup yet */
    }
    if (bakAge < this.backupEveryMs) return
    let current: string
    try {
      current = await readFile(this.projectPath(id), 'utf8')
      JSON.parse(current) // never copy a corrupt file over a good backup
    } catch {
      return
    }
    await this.atomicWrite(this.backupPath(id), current)
  }

  async deleteProject(id: ProjectId): Promise<void> {
    this.assertId(id)
    await this.serial(id, async () => {
      await mkdir(this.trashDir, { recursive: true })
      try {
        await rename(this.projectPath(id), join(this.trashDir, `${id}-${this.now()}.json`))
      } catch {
        await rm(this.projectPath(id), { force: true })
      }
      await rm(this.backupPath(id), { force: true })
      await this.pruneTrash()
    })
  }

  /** Deleted projects, newest first (for a future "restore" UI). */
  async listTrash(): Promise<{ file: string; id: ProjectId; deletedAt: number }[]> {
    const files = await readdir(this.trashDir).catch(() => [] as string[])
    return files
      .map((file) => {
        const m = /^(prj_[0-9a-z]+)-(\d+)\.json$/.exec(file)
        return m ? { file, id: m[1] as ProjectId, deletedAt: Number(m[2]) } : null
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.deletedAt - a.deletedAt)
  }

  /** Moves a trashed project back. Returns it, or null if not found. */
  /** Trash entries with the name and size the "Recently deleted" list shows. */
  async listTrashSummaries(): Promise<TrashedProjectSummary[]> {
    const items = await this.listTrash()
    const rows = await Promise.all(
      items.map(async (t): Promise<TrashedProjectSummary | null> => {
        try {
          const s = summarizeRaw(await this.readJson(join(this.trashDir, t.file)))
          if (!s) return null
          return {
            trashId: t.file,
            id: s.id,
            name: s.name,
            screenCount: s.screenCount,
            thumbnail: s.thumbnail,
            deletedAt: new Date(t.deletedAt).toISOString(),
          }
        } catch {
          return null
        }
      }),
    )
    return rows.filter((r): r is TrashedProjectSummary => !!r)
  }

  /**
   * Moves a trashed project back. If a project with the same id exists again
   * (restored twice), the copy gets a new id instead of overwriting it.
   */
  async restoreFromTrash(file: string): Promise<Project | null> {
    const entry = (await this.listTrash()).find((t) => t.file === file)
    if (!entry) return null
    let project = migrateProject(await this.readJson(join(this.trashDir, entry.file)))
    const exists = await stat(this.projectPath(project.id)).then(
      () => true,
      () => false,
    )
    if (exists) project = { ...project, id: newProjectId(), name: `${project.name} (restored)` }
    await this.saveProject(project)
    await rm(join(this.trashDir, entry.file), { force: true })
    return project
  }

  /** Permanently removes one trash entry. Unknown ids are ignored. */
  async deleteFromTrash(file: string): Promise<void> {
    const entry = (await this.listTrash()).find((t) => t.file === file)
    if (entry) await rm(join(this.trashDir, entry.file), { force: true })
  }

  private async pruneTrash() {
    const items = await this.listTrash()
    await Promise.all(
      items.slice(this.trashLimit).map((t) => rm(join(this.trashDir, t.file), { force: true })),
    )
  }

  async loadSettings(): Promise<AppSettings> {
    try {
      const raw = JSON.parse(await readFile(join(this.root, 'settings.json'), 'utf8'))
      return {
        ...DEFAULT_SETTINGS,
        ...raw,
        providers: { ...DEFAULT_SETTINGS.providers, ...raw.providers },
        canvas: { ...DEFAULT_SETTINGS.canvas, ...raw.canvas },
        export: { ...DEFAULT_SETTINGS.export, ...raw.export },
      }
    } catch {
      return structuredClone(DEFAULT_SETTINGS)
    }
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    const data = JSON.stringify(settings, null, 2)
    await this.serial('settings', async () => {
      await mkdir(this.root, { recursive: true })
      await this.atomicWrite(join(this.root, 'settings.json'), data)
    })
  }
}
