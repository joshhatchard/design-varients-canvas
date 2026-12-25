import { nowIso } from '../ids'
import type { DesignSystem, DesignSystemVersion, DesignTokens } from '../types/design-system'
import { changedSections } from './normalize'

/** Versions kept per system (oldest dropped first, the original is always kept). */
export const MAX_VERSIONS = 40

let seq = 0
const newVersionId = () => `dsv_${Date.now().toString(36)}${(seq++).toString(36)}`

/**
 * Returns the history after applying `next` over the system's current tokens.
 * The first apply also records the starting point as "Original". Nothing is
 * added when the tokens didn't change.
 */
export function recordVersion(
  ds: Pick<DesignSystem, 'tokens' | 'history'>,
  next: DesignTokens,
  meta: { label: string; source: DesignSystemVersion['source'] },
): DesignSystemVersion[] {
  const history = [...(ds.history ?? [])]
  const sections = changedSections(ds.tokens, next)
  if (!sections.length) return history
  if (!history.length)
    history.push({
      id: newVersionId(),
      label: 'Original',
      source: 'initial',
      sections: [],
      tokens: structuredClone(ds.tokens),
      createdAt: nowIso(),
    })
  history.push({
    id: newVersionId(),
    label: meta.label.slice(0, 120),
    source: meta.source,
    sections,
    tokens: structuredClone(next),
    createdAt: nowIso(),
  })
  if (history.length > MAX_VERSIONS) history.splice(1, history.length - MAX_VERSIONS)
  return history
}

/** The newest version whose tokens equal the current ones (the one in use). */
export function currentVersionId(ds: Pick<DesignSystem, 'tokens' | 'history'>): string | null {
  const cur = JSON.stringify(ds.tokens)
  const hit = [...(ds.history ?? [])].reverse().find((v) => JSON.stringify(v.tokens) === cur)
  return hit?.id ?? null
}
