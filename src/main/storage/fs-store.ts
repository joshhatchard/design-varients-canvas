import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Project, ProjectSummary } from '@shared/types/project'
import type { ProjectId } from '@shared/types/ids'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/types/settings'

/**
 * JSON-file storage under the app's userData dir:
 *   <root>/projects/<id>.json   one file per project (atomic write via rename)
 *   <root>/settings.json
 * TODO(persistence workstream): migrations keyed on schemaVersion, backups.
 */
export class FsStore {
  constructor(private root: string) {}

  private get projectsDir() {
    return join(this.root, 'projects')
  }

  private async atomicWrite(path: string, data: string) {
    const tmp = `${path}.${process.pid}.tmp`
    await writeFile(tmp, data, 'utf8')
    await rename(tmp, path)
  }

  async listProjects(): Promise<ProjectSummary[]> {
    await mkdir(this.projectsDir, { recursive: true })
    const files = (await readdir(this.projectsDir)).filter((f) => f.endsWith('.json'))
    const rows = await Promise.all(
      files.map(async (f): Promise<ProjectSummary | null> => {
        try {
          const p = JSON.parse(await readFile(join(this.projectsDir, f), 'utf8')) as Project
          return {
            id: p.id,
            name: p.name,
            screenCount: p.screens.length,
            thumbnail: p.thumbnail,
            updatedAt: p.updatedAt,
          }
        } catch {
          return null
        }
      }),
    )
    return rows
      .filter((r): r is ProjectSummary => !!r)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async loadProject(id: ProjectId): Promise<Project | null> {
    try {
      return JSON.parse(await readFile(join(this.projectsDir, `${id}.json`), 'utf8')) as Project
    } catch {
      return null
    }
  }

  async saveProject(project: Project): Promise<void> {
    if (!/^prj_[0-9a-z]+$/.test(project.id)) throw new Error('Invalid project id')
    await mkdir(this.projectsDir, { recursive: true })
    await this.atomicWrite(join(this.projectsDir, `${project.id}.json`), JSON.stringify(project))
  }

  async deleteProject(id: ProjectId): Promise<void> {
    if (!/^prj_[0-9a-z]+$/.test(id)) throw new Error('Invalid project id')
    await rm(join(this.projectsDir, `${id}.json`), { force: true })
  }

  async loadSettings(): Promise<AppSettings> {
    try {
      const raw = JSON.parse(await readFile(join(this.root, 'settings.json'), 'utf8'))
      return {
        ...DEFAULT_SETTINGS,
        ...raw,
        providers: { ...DEFAULT_SETTINGS.providers, ...raw.providers },
      }
    } catch {
      return structuredClone(DEFAULT_SETTINGS)
    }
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await mkdir(this.root, { recursive: true })
    await this.atomicWrite(join(this.root, 'settings.json'), JSON.stringify(settings, null, 2))
  }
}
