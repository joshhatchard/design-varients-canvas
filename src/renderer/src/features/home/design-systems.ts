import type { DesignSystem, Project } from '@shared/types'

export interface SystemGroup {
  /** The newest project's copy of the system. */
  system: DesignSystem
  /** Projects that use exactly these tokens, newest first. */
  projects: Project[]
}

/** One card per distinct token set: projects that share a system are counted together. */
export function groupDesignSystems(projects: readonly Project[]): SystemGroup[] {
  const groups = new Map<string, SystemGroup>()
  const sorted = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  for (const p of sorted) {
    const key = JSON.stringify(p.designSystem.tokens)
    const g = groups.get(key)
    if (g) g.projects.push(p)
    else groups.set(key, { system: p.designSystem, projects: [p] })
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
