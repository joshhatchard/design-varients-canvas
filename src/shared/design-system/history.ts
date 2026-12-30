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
 * added when the tokens and guidelines didn't change.
 */
export function recordVersion(
  ds: Pick<DesignSystem, 'tokens' | 'history'> & Partial<Pick<DesignSystem, 'guidelines'>>,
  next: DesignTokens,
  meta: { label: string; source: DesignSystemVersion['source'] },
  guidelines = ds.guidelines,
): DesignSystemVersion[] {
  let history = [...(ds.history ?? [])]
  const sections = changedSections(ds.tokens, next)
  const rulesChanged = JSON.stringify(ds.guidelines) !== JSON.stringify(guidelines)
  if (!sections.length && !rulesChanged) return history

  if (rulesChanged && ds.guidelines) {
    // Legacy token-only versions inherit the rules in effect before the switch.
    const previous = structuredClone(ds.guidelines)
    history = history.map((version) =>
      version.guidelines === undefined ? { ...version, guidelines: previous } : version,
    )
  }
  if (!history.length)
    history.push({
      id: newVersionId(),
      label: 'Original',
      source: 'initial',
      sections: [],
      tokens: structuredClone(ds.tokens),
      guidelines: structuredClone(ds.guidelines),
      createdAt: nowIso(),
    })
  else if (rulesChanged && !currentVersionId({ ...ds, history })) {
    history.push({
      id: newVersionId(),
      label: 'Before guideline change',
      source: 'manual',
      sections: changedSections(history.at(-1)!.tokens, ds.tokens),
      tokens: structuredClone(ds.tokens),
      guidelines: structuredClone(ds.guidelines),
      createdAt: nowIso(),
    })
  }
  history.push({
    id: newVersionId(),
    label: meta.label.slice(0, 120),
    source: meta.source,
    sections,
    tokens: structuredClone(next),
    guidelines: structuredClone(guidelines),
    createdAt: nowIso(),
  })
  if (history.length > MAX_VERSIONS) history.splice(1, history.length - MAX_VERSIONS)
  return history
}

/** The newest version matching the current tokens and any recorded guidelines. */
export function currentVersionId(
  ds: Pick<DesignSystem, 'tokens' | 'history'> & Partial<Pick<DesignSystem, 'guidelines'>>,
): string | null {
  const cur = JSON.stringify(ds.tokens)
  const hit = [...(ds.history ?? [])]
    .reverse()
    .find(
      (v) =>
        JSON.stringify(v.tokens) === cur &&
        (v.guidelines === undefined ||
          JSON.stringify(v.guidelines) === JSON.stringify(ds.guidelines)),
    )
  return hit?.id ?? null
}
