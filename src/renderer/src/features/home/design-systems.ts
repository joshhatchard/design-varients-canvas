import { currentVersionId } from '@shared/design-system/history'
import type { DesignSystem, Project } from '@shared/types'

export interface SystemGroup {
  /** The newest project's copy, preferring one that didn't switch to these tokens. */
  system: DesignSystem
  /** Projects that use exactly these tokens, newest first. */
  projects: Project[]
}

/** Starts the history label of a switch to another project's system. */
export const SWITCHED_LABEL = 'Switched to '

/** Whether the current tokens came from a switch (or restoring one). */
function isBorrowed(ds: DesignSystem): boolean {
  const id = currentVersionId(ds)
  return !!ds.history?.find((v) => v.id === id)?.label.includes(SWITCHED_LABEL)
}

/** One card per distinct token set: projects that share a system are counted together. */
export function groupDesignSystems(projects: readonly Project[]): SystemGroup[] {
  const groups = new Map<string, SystemGroup>()
  const sorted = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  for (const p of sorted) {
    const key = JSON.stringify(p.designSystem.tokens)
    const g = groups.get(key)
    if (g) {
      // A project that switched keeps its own name; don't show the system under it.
      if (isBorrowed(g.system) && !isBorrowed(p.designSystem)) g.system = p.designSystem
      g.projects.push(p)
    } else groups.set(key, { system: p.designSystem, projects: [p] })
  }
  return [...groups.values()]
}

/** Short display name: "Honix system" -> "Honix"; falls back to the product name. */
export function systemLabel(ds: DesignSystem): string {
  const name = ds.name.replace(/\s+system$/i, '').trim()
  return name && name !== 'Untitled' ? name : ds.brief.productName || 'Untitled'
}

/** "Geist + Geist Mono · 8px radius" */
export function systemSummary(ds: DesignSystem): string {
  const f = ds.tokens.typography.fonts
  const fonts =
    f.display.family === f.sans.family ? f.sans.family : `${f.display.family} + ${f.sans.family}`
  return `${fonts} · ${ds.tokens.radius.md} radius`
}
