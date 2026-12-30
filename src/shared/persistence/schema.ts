import { createDesignSystem, EMPTY_BRIEF } from '../design-system/defaults'
import { normalizeTokens } from '../design-system/normalize'
import { nowIso } from '../ids'
import type { DesignSystem } from '../types/design-system'
import type { CanvasNote, Project, ProjectSummary } from '../types/project'
import { NOTE_COLORS } from '../types/project'
import { DEFAULT_PROJECT_VIEWPORT, PROJECT_SCHEMA_VERSION } from '../types/project'
import type { Screen, Variant } from '../types/screen'
import { DEVICE_SIZES } from '../types/screen'
import { normalizePrototypeScript } from '../microflows/prototype'

/**
 * Project schema versioning, migrations and load-time repair.
 *
 * Every project read from disk, IndexedDB or an imported file goes through
 * `migrateProject()`, which:
 *  1. runs each migration from the file's `schemaVersion` up to the current one,
 *  2. fills in fields that older or hand-edited files lack (`normalizeProject`),
 *  3. repairs work that can't survive a restart: variants still `pending` or
 *     `streaming` become `error` ("Interrupted"), and groups still `generating`
 *     are closed, so the canvas never shows a spinner that will never finish.
 *
 * To change the schema: bump PROJECT_SCHEMA_VERSION in types/project.ts and add
 * a migration keyed by the version it upgrades FROM. Migrations take and return
 * plain JSON (never assume the shape of a newer type) and must be pure.
 */

type Json = Record<string, unknown>

/** Upgrades a raw project object from version `key` to `key + 1`. */
export type Migration = (raw: Json) => Json

export const MIGRATIONS: Record<number, Migration> = {
  // v0 → v1: files written before schemaVersion existed. Shape is otherwise
  // the same; normalizeProject fills any gaps.
  0: (raw) => ({ ...raw, schemaVersion: 1 }),
  // v1 → v2: reveal the design system card from the old blank and template starting views.
  1: (raw) => {
    const vp = raw.viewport
    if (
      isObj(vp) &&
      vp.x === -80 &&
      vp.y === -80 &&
      (vp.zoom === 0.5 || vp.zoom === 0.6 || vp.zoom === 0.35)
    )
      return { ...raw, viewport: { ...DEFAULT_PROJECT_VIEWPORT, zoom: vp.zoom } }
    return raw
  },
}

export class ProjectLoadError extends Error {
  constructor(
    message: string,
    readonly code: 'not-a-project' | 'too-new' | 'migration-failed',
  ) {
    super(message)
    this.name = 'ProjectLoadError'
  }
}

const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The schema version a raw value claims, or 0 if it has none. */
export function schemaVersionOf(raw: unknown): number {
  if (!isObj(raw)) return 0
  const v = raw.schemaVersion
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
}

/** Runs migrations only (no repair). Exposed for tests and tooling. */
export function runMigrations(
  raw: Json,
  migrations: Record<number, Migration> = MIGRATIONS,
  target = PROJECT_SCHEMA_VERSION as number,
): Json {
  let version = schemaVersionOf(raw)
  if (version > target)
    throw new ProjectLoadError(
      `This project was saved by a newer version of Variant (schema ${version}). Update the app to open it.`,
      'too-new',
    )
  let out = raw
  while (version < target) {
    const m = migrations[version]
    if (!m) throw new ProjectLoadError(`No migration from schema ${version}`, 'migration-failed')
    try {
      out = m(structuredClone(out))
    } catch (e) {
      throw new ProjectLoadError(
        `Migration from schema ${version} failed: ${(e as Error).message}`,
        'migration-failed',
      )
    }
    version += 1
    out.schemaVersion = version
  }
  return out
}

/**
 * Turns anything read from storage into a current, well-formed Project.
 * Throws ProjectLoadError if the value isn't a project at all or is too new.
 */
export function migrateProject(raw: unknown): Project {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id.startsWith('prj_'))
    throw new ProjectLoadError('Not a Variant project', 'not-a-project')
  return normalizeProject(runMigrations(raw))
}

/** Like migrateProject but returns null instead of throwing. */
export function tryMigrateProject(raw: unknown): Project | null {
  try {
    return migrateProject(raw)
  } catch {
    return null
  }
}

const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

function normalizeDesignSystem(raw: unknown, projectName: string): DesignSystem {
  const fresh = createDesignSystem(`${projectName} system`)
  if (!isObj(raw)) return fresh
  const groups = arr<DesignSystem['variantGroups'][number]>(raw.variantGroups).map((g) =>
    g.status === 'generating' ? { ...g, status: 'error' as const, error: 'Interrupted' } : g,
  )
  return {
    id:
      typeof raw.id === 'string' && raw.id.startsWith('ds_')
        ? (raw.id as DesignSystem['id'])
        : fresh.id,
    name: str(raw.name, fresh.name),
    tokens: normalizeTokens(raw.tokens),
    brief: {
      ...structuredClone(EMPTY_BRIEF),
      ...(isObj(raw.brief) ? raw.brief : {}),
    } as DesignSystem['brief'],
    guidelines: arr(raw.guidelines),
    variantGroups: groups,
    // Version history (design-system workstream): drop malformed entries.
    ...(Array.isArray(raw.history)
      ? {
          history: arr<NonNullable<DesignSystem['history']>[number]>(raw.history)
            .filter((v) => isObj(v) && typeof v.id === 'string' && isObj(v.tokens))
            .map((v) => ({ ...v, tokens: normalizeTokens(v.tokens) })),
        }
      : {}),
    updatedAt: str(raw.updatedAt, fresh.updatedAt),
  }
}

function normalizeVariant(v: Variant): Variant {
  const html = typeof v.html === 'string' ? v.html : ''
  // A microflow's prototype script: a string or nothing (older files have none).
  const { script: rawScript, ...rest } = v
  const script = normalizePrototypeScript(rawScript)
  const base = { ...rest, html, ...(script ? { script } : {}) } as Variant
  // A run can't resume after a restart, and its partial HTML may be cut off mid-tag.
  if (v.status === 'pending' || v.status === 'streaming')
    return { ...base, status: 'error', error: 'Interrupted' }
  return base
}

function normalizeScreen(raw: unknown, now: string): Screen | null {
  if (!isObj(raw) || typeof raw.id !== 'string') return null
  const device = (str(raw.device, 'desktop') as Screen['device']) ?? 'desktop'
  const size =
    device !== 'custom' && DEVICE_SIZES[device] ? DEVICE_SIZES[device] : DEVICE_SIZES.desktop
  const f = isObj(raw.frame) ? raw.frame : {}
  const variants = arr<Variant>(raw.variants).filter(isObj).map(normalizeVariant)
  const ids = new Set(variants.map((v) => v.id))
  const variantGroups = arr<Screen['variantGroups'][number]>(raw.variantGroups)
    .filter(isObj)
    .map((g) => ({
      ...g,
      variantIds: arr<Variant['id']>(g.variantIds).filter((id) => ids.has(id)),
      status: g.status === 'generating' ? ('open' as const) : g.status,
    }))
  const current = raw.currentVariantId as Screen['currentVariantId']
  // Older files have no kind (a page); anything unknown is treated as a page too.
  const { kind: _kind, ...rest } = raw
  return {
    ...(rest as unknown as Screen),
    ...(raw.kind === 'microflow' ? { kind: 'microflow' as const } : {}),
    name: str(raw.name, 'Untitled screen'),
    device,
    frame: {
      x: num(f.x, 0),
      y: num(f.y, 0),
      width: num(f.width, size.width),
      height: num(f.height, size.height),
    },
    variants,
    variantGroups,
    currentVariantId: current && ids.has(current) ? current : undefined,
    createdAt: str(raw.createdAt, now),
    updatedAt: str(raw.updatedAt, now),
  }
}

/** A canvas note, or null if it can't be one. */
function normalizeNote(raw: unknown, now: string): CanvasNote | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id.startsWith('note_')) return null
  if (raw.kind !== 'sticky' && raw.kind !== 'comment') return null
  const note: CanvasNote = {
    id: raw.id as CanvasNote['id'],
    kind: raw.kind,
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    text: str(raw.text, ''),
    createdAt: str(raw.createdAt, now),
  }
  if (note.kind === 'sticky')
    note.color = (NOTE_COLORS as readonly unknown[]).includes(raw.color)
      ? (raw.color as CanvasNote['color'])
      : 'yellow'
  if (note.kind === 'comment' && raw.resolved === true) note.resolved = true
  return note
}

/** The saved view, with defaults for missing or invalid fields. */
function normalizeViewport(raw: unknown): Project['viewport'] {
  const vp = isObj(raw) ? raw : {}
  const d = DEFAULT_PROJECT_VIEWPORT
  const x = num(vp.x, d.x)
  const y = num(vp.y, d.y)
  const zoom = num(vp.zoom, d.zoom) || d.zoom
  return { x, y, zoom }
}

/** Fills missing fields and repairs interrupted work. Expects a current-version object. */
export function normalizeProject(raw: Json): Project {
  const now = nowIso()
  const name = str(raw.name, 'Untitled')
  const project: Project = {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: raw.id as Project['id'],
    name,
    onboarded: raw.onboarded === true,
    designSystem: normalizeDesignSystem(raw.designSystem, name),
    screens: arr<unknown>(raw.screens)
      .map((s) => normalizeScreen(s, now))
      .filter((s): s is Screen => !!s),
    chat: arr<Project['chat'][number]>(raw.chat)
      .filter(isObj)
      .map((m) => (m.status === 'streaming' ? { ...m, status: 'error' as const } : m)),
    viewport: normalizeViewport(raw.viewport),
    createdAt: str(raw.createdAt, now),
    updatedAt: str(raw.updatedAt, now),
  }
  const notes = arr<unknown>(raw.notes)
    .map((n) => normalizeNote(n, now))
    .filter((n): n is CanvasNote => !!n)
  if (notes.length) project.notes = notes
  const designSystems = arr<unknown>(raw.designSystems)
    .filter(isObj)
    .map((d) => normalizeDesignSystem(d, name))
  if (designSystems.length) project.designSystems = designSystems
  if (typeof raw.thumbnail === 'string') project.thumbnail = raw.thumbnail
  return project
}

/** The project home row for a project. */
export function summarizeProject(p: Project): ProjectSummary {
  return {
    id: p.id,
    name: p.name,
    screenCount: p.screens.length,
    thumbnail: p.thumbnail,
    updatedAt: p.updatedAt,
  }
}

/** Summary straight from raw JSON without a full migrate (cheap, for listing). */
export function summarizeRaw(raw: unknown): ProjectSummary | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id.startsWith('prj_')) return null
  return {
    id: raw.id as Project['id'],
    name: str(raw.name, 'Untitled'),
    screenCount: arr(raw.screens).length,
    thumbnail: typeof raw.thumbnail === 'string' ? raw.thumbnail : undefined,
    updatedAt: str(raw.updatedAt, ''),
  }
}
