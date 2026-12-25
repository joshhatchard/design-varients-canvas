import { newProjectId, nowIso } from '../ids'
import type { Project } from '../types/project'
import { migrateProject, ProjectLoadError } from './schema'

/**
 * Portable project files (`.variant.json`): a whole project in one JSON file
 * the user can back up, move between machines, or share. The envelope lets us
 * recognise the file and change the wrapper later without touching Project.
 */
export const PROJECT_FILE_FORMAT = 'variant-project'
export const PROJECT_FILE_VERSION = 1
export const PROJECT_FILE_EXTENSION = '.variant.json'
export const PROJECT_FILE_MIME = 'application/json'

export interface ProjectFile {
  format: typeof PROJECT_FILE_FORMAT
  version: typeof PROJECT_FILE_VERSION
  exportedAt: string
  /** App version that wrote it, for support. */
  app?: string
  project: Project
}

export function serializeProjectFile(project: Project, app?: string): string {
  const file: ProjectFile = {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    exportedAt: nowIso(),
    ...(app ? { app } : {}),
    project,
  }
  return JSON.stringify(file, null, 2)
}

/**
 * Reads a project file (or a bare project JSON, as written by the desktop
 * store). By default the import gets a fresh id so it never overwrites the
 * project it came from; pass `keepId` to restore a backup in place.
 */
export function parseProjectFile(text: string, opts: { keepId?: boolean } = {}): Project {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ProjectLoadError('The file is not valid JSON', 'not-a-project')
  }
  const inner =
    raw && typeof raw === 'object' && (raw as { format?: unknown }).format === PROJECT_FILE_FORMAT
      ? (raw as { project?: unknown }).project
      : raw
  const project = migrateProject(inner)
  if (opts.keepId) return project
  const now = nowIso()
  return { ...project, id: newProjectId(), createdAt: now, updatedAt: now }
}
