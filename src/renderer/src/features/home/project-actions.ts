import type { DvBridge } from '@shared/bridge'
import { newDesignSystemId, newProjectId, nowIso } from '@shared/ids'
import type { DesignSystem, Project, ProjectId } from '@shared/types'
import { createEmptyProject } from '../../state/project-store'

/** A copy of a project with a new id and name. Screens, chat and system come along. */
export function duplicateProject(p: Project, name = `${p.name} copy`): Project {
  const now = nowIso()
  const copy = structuredClone(p)
  copy.id = newProjectId()
  copy.name = name
  copy.designSystem.id = newDesignSystemId()
  copy.createdAt = now
  copy.updatedAt = now
  return copy
}

/** A fresh project that starts from an existing design system (no screens). */
export function projectFromDesignSystem(ds: DesignSystem, name: string): Project {
  const p = createEmptyProject(name)
  p.designSystem = {
    ...structuredClone(ds),
    id: newDesignSystemId(),
    variantGroups: [],
    updatedAt: p.createdAt,
  }
  p.onboarded = true
  return p
}

export async function renameProject(
  bridge: DvBridge,
  id: ProjectId,
  name: string,
): Promise<boolean> {
  const trimmed = name.trim()
  if (!trimmed) return false
  const p = await bridge.projects.load(id)
  if (!p || p.name === trimmed) return false
  await bridge.projects.save({ ...p, name: trimmed, updatedAt: nowIso() })
  return true
}

export async function duplicateProjectById(
  bridge: DvBridge,
  id: ProjectId,
): Promise<Project | null> {
  const p = await bridge.projects.load(id)
  if (!p) return null
  const copy = duplicateProject(p)
  await bridge.projects.save(copy)
  return copy
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/** "Edited just now" / "Edited 3 hours ago" / "Edited yesterday". */
export function formatEdited(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return 'Edited'
  const secs = Math.round((t - now) / 1000)
  if (Math.abs(secs) < 60) return 'Edited just now'
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  for (const [unit, size] of UNITS)
    if (Math.abs(secs) >= size) return `Edited ${rtf.format(Math.round(secs / size), unit)}`
  return 'Edited just now'
}

export type SortKey = 'edited' | 'name'

/** Search by name (case and accent insensitive) and sort. */
export function filterProjects<T extends { name: string; updatedAt: string }>(
  rows: readonly T[],
  query: string,
  sort: SortKey,
): T[] {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const q = fold(query.trim())
  const hits = q ? rows.filter((r) => fold(r.name).includes(q)) : [...rows]
  return hits.sort((a, b) =>
    sort === 'name'
      ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
      : b.updatedAt.localeCompare(a.updatedAt),
  )
}

/** "a pricing page for my yoga studio app" -> "Pricing page for my yoga". */
export function projectNameFromPrompt(prompt: string): string {
  const words = prompt
    .replace(/[^\p{L}\p{N}\s'-]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const skip = new Set(['a', 'an', 'the', 'make', 'design', 'create', 'build', 'me', 'please'])
  while (words.length && skip.has(words[0]!.toLowerCase())) words.shift()
  if (words.length === 0) return 'Untitled'
  const name = words.slice(0, 5).join(' ')
  const short = name.length > 40 ? `${name.slice(0, 39).trimEnd()}…` : name
  return short[0]!.toUpperCase() + short.slice(1)
}

/** "Good morning" / "Good afternoon" / "Good evening" for a given hour. */
export function greeting(hour: number): string {
  if (hour < 5) return 'Good evening'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "Deleted 3 hours ago", from the same relative-time helper as "Edited …". */
export function formatDeleted(iso: string, now?: number): string {
  return formatEdited(iso, now).replace(/^Edited/, 'Deleted')
}
