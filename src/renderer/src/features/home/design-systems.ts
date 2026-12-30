import { diffTokens } from '@shared/design-system/diff'
import { currentVersionId } from '@shared/design-system/history'
import type { DesignSystem, DesignTokens, Project } from '@shared/types'

export interface SystemGroup {
  /** The newest project's copy, preferring one that didn't switch to these tokens. */
  system: DesignSystem
  /** Projects that use these tokens (switched ones may hold extra colours), newest first. */
  projects: Project[]
}

/** Starts the history label of a switch to another project's system. */
export const SWITCHED_LABEL = 'Switched to '

/** History label of a fine-tune, which is written to every project sharing a system. */
export const FINE_TUNED_LABEL = 'Fine-tuned'

/** Whether the current tokens came from a switch (or restoring or fine-tuning one). */
function isBorrowed(ds: DesignSystem): boolean {
  const history = ds.history ?? []
  const id = currentVersionId(ds)
  let i = history.findIndex((v) => v.id === id)
  while (history[i]?.label === FINE_TUNED_LABEL) i--
  return !!history[i]?.label.includes(SWITCHED_LABEL)
}

/** Whether `tokens` are `base` plus, at most, some extra custom colours. */
function extendsSystem(tokens: DesignTokens, base: DesignTokens): boolean {
  const rest = structuredClone(tokens)
  for (const name of Object.keys(tokens.colors).filter((n) => !(n in base.colors))) {
    delete rest.colors[name]
    delete rest.darkColors?.[name]
  }
  return diffTokens(base, rest).length === 0
}

const newestFirst = (a: Project, b: Project) => b.updatedAt.localeCompare(a.updatedAt)

/** One card per distinct token set: projects that share a system are counted together. */
export function groupDesignSystems(projects: readonly Project[]): SystemGroup[] {
  const groups = new Map<string, SystemGroup>()
  // Systems' own projects go first, so a group takes its name from one of them.
  // Then borrowers, fewest colours first.
  const sorted = [...projects].sort(
    (a, b) =>
      Number(isBorrowed(a.designSystem)) - Number(isBorrowed(b.designSystem)) ||
      (isBorrowed(a.designSystem)
        ? Object.keys(a.designSystem.tokens.colors).length -
          Object.keys(b.designSystem.tokens.colors).length
        : 0) ||
      newestFirst(a, b),
  )
  for (const p of sorted) {
    const { tokens } = p.designSystem
    const key = JSON.stringify(tokens)
    const g =
      groups.get(key) ??
      (isBorrowed(p.designSystem)
        ? [...groups.values()].find((x) => extendsSystem(tokens, x.system.tokens))
        : undefined)
    if (g) g.projects.push(p)
    else groups.set(key, { system: p.designSystem, projects: [p] })
  }
  const out = [...groups.values()]
  for (const g of out) g.projects.sort(newestFirst)
  return out.sort((a, b) => newestFirst(a.projects[0]!, b.projects[0]!))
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
