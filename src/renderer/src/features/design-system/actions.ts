import { applyChanges, diffTokens } from '@shared/design-system/diff'
import { exportDesignMd, importDesignMd } from '@shared/design-system/designmd'
import { currentVersionId, recordVersion } from '@shared/design-system/history'
import { normalizeTokens } from '@shared/design-system/normalize'
import { getPreset } from '@shared/design-system/presets'
import { designSystemChangePrompt, parseDesignSystemChange } from '@shared/design-system/prompt'
import { tokensToThemeCss } from '@shared/design-system/css'
import { colorsInUse } from '@shared/design-system/usage'
import { importFromSite, type SiteImportResult } from '@shared/design-system/site-import'
import type {
  DesignGuideline,
  DesignSystem,
  DesignSystemVersion,
  DesignTokens,
  TokenSection,
  VariantGroupId,
} from '@shared/types'
import { emit } from '../../lib/event-bus'
import { getBridge } from '../../platform'
import { runAI } from '../../state/ai-runner'
import { generateDesignSystemVariants } from '../../state/generation'
import { useProject } from '../../state/project-store'
import { SWITCHED_LABEL, systemLabel } from '../home/design-systems'
import { useDsEditor, type Proposal } from './editor-store'
import { fetchSite } from './fetch-site'

/**
 * Design-system actions used by the panel and the editor. Every token write
 * goes through `applyTokens` (sanitised), and every whole change (preset,
 * option, prompt, import, restore) through `commitTokens`, which also saves a
 * version to the history so it can be rolled back.
 */

const ds = () => {
  const p = useProject.getState().project
  if (!p) throw new Error('No project open')
  return p.designSystem
}

export function currentTokens(): DesignTokens {
  return ds().tokens
}

export function applyTokens(tokens: DesignTokens): void {
  useProject.getState().setTokens(normalizeTokens(tokens, ds().tokens))
}

type VersionMeta = { label: string; source: DesignSystemVersion['source'] }

/**
 * Applies tokens and records a version in the history, as one undo step.
 * Anything missing is filled from `base`; pass the tokens themselves when they
 * are a complete set, so colours they don't have are removed.
 */
export function commitTokens(
  tokens: DesignTokens,
  meta: VersionMeta,
  base = ds().tokens,
  guidelines?: DesignGuideline[],
): void {
  const next = normalizeTokens(tokens, base)
  const history = recordVersion(ds(), next, meta, guidelines)
  useProject
    .getState()
    .updateDesignSystem({ tokens: next, history, ...(guidelines && { guidelines }) })
}

/**
 * `next` plus the custom colours it lacks that screens or its own component
 * recipes still use, so removing colours never leaves anything uncoloured.
 */
function keepUsedColors(next: DesignTokens): DesignTokens {
  const { designSystem, screens } = useProject.getState().project!
  const { colors, darkColors } = designSystem.tokens
  const sources = [
    ...screens.flatMap((s) => s.variants.flatMap((v) => [v.html, v.script ?? ''])),
    ...Object.values(next.components ?? {}),
  ]
  const missing = Object.keys(colors).filter((name) => !(name in next.colors))
  const out = structuredClone(next)
  for (const name of colorsInUse(missing, sources)) {
    out.colors[name] = colors[name]!
    // Kept even when the incoming system has no dark palette of its own.
    if (darkColors?.[name]) out.darkColors = { ...out.darkColors, [name]: darkColors[name] }
  }
  return out
}

/** Saves the current tokens (e.g. after manual edits) as a named version. */
export function saveVersion(label = 'Manual edits'): void {
  const d = ds()
  const history = d.history ?? []
  const last = history.at(-1)
  const next = last
    ? recordVersion(
        { tokens: last.tokens, history, guidelines: last.guidelines ?? d.guidelines },
        d.tokens,
        { label, source: 'manual' },
        d.guidelines,
      )
    : [
        {
          id: `dsv_${Date.now().toString(36)}`,
          label,
          source: 'manual' as const,
          sections: [],
          tokens: structuredClone(d.tokens),
          guidelines: structuredClone(d.guidelines),
          createdAt: new Date().toISOString(),
        },
      ]
  useProject.getState().updateDesignSystem({ history: next })
}

/** Rolls back to a saved version (unsaved manual edits are saved first). */
export function restoreVersion(id: string): void {
  const v = ds().history?.find((x) => x.id === id)
  if (!v) return
  if ((ds().history ?? []).length && currentVersionId(ds()) === null)
    saveVersion('Edits before restore')
  const restored = keepUsedColors(v.tokens)
  commitTokens(
    restored,
    { label: `Restored "${v.label}"`, source: 'restore' },
    restored,
    v.guidelines,
  )
  emit({ type: 'toast', level: 'info', message: `Restored "${v.label}"` })
}

type TokenPatch = (edit: (draft: DesignTokens) => void) => void
let patchTarget: TokenPatch | null = null

/**
 * Sends the token editors' edits somewhere other than the open project (the
 * home fine-tune view edits a draft). Returns the function that undoes it.
 */
export function redirectTokenPatches(target: TokenPatch): () => void {
  patchTarget = target
  return () => {
    if (patchTarget === target) patchTarget = null
  }
}

/** Edit a copy of the current tokens and apply it. */
export function patchTokens(edit: (draft: DesignTokens) => void): void {
  if (patchTarget) return patchTarget(edit)
  const draft = structuredClone(ds().tokens)
  edit(draft)
  applyTokens(draft)
}

export function applyPreset(id: string): void {
  const preset = getPreset(id)
  if (!preset) return
  commitTokens(structuredClone(preset.tokens), { label: `${preset.name} preset`, source: 'preset' })
  emit({ type: 'toast', level: 'info', message: `Applied the ${preset.name} preset` })
}

/** Asks the AI for a change and returns it as a proposal (nothing is applied yet). */
export async function proposeChange(
  request: string,
  section?: TokenSection,
  signal?: AbortSignal,
): Promise<Proposal> {
  const before = structuredClone(ds().tokens)
  const text = await runAI(designSystemChangePrompt({ ds: ds(), request, section }), { signal })
  const { tokens, summary } = parseDesignSystemChange(text, before, section)
  return {
    title: 'Proposed change',
    source: 'From your prompt',
    summary,
    prompt: request,
    section,
    before,
    after: tokens,
    meta: { label: summary || request, source: 'prompt' },
  }
}

/** Tokens with the ticked changes of a proposal: what is previewed and applied. */
export function normalizeForPreview(
  before: DesignTokens,
  after: DesignTokens,
  paths: string[],
): DesignTokens {
  // With everything ticked, take `after` as is so it matches its source exactly.
  const all = diffTokens(before, after).every((c) => paths.includes(c.path))
  // A recipe left unticked may still need a colour whose removal is ticked.
  const next = keepUsedColors(all ? after : applyChanges(before, after, paths))
  // `next` is a complete set: filling gaps from it keeps removed colours removed.
  return normalizeTokens(next, next)
}

/** Shows a proposal in the editor (opening it if needed). */
export function showProposal(p: Proposal): void {
  useDsEditor.getState().setProposal(p)
}

/** Applies the ticked changes of a proposal and saves a version. */
export function applyProposal(p: Proposal, selectedPaths: Iterable<string>): void {
  const paths = [...selectedPaths]
  const next = normalizeForPreview(p.before, p.after, paths)
  // Taking only some of another system's changes isn't switching to it.
  const partial = diffTokens(p.before, p.after).some((c) => !paths.includes(c.path))
  const label =
    partial && p.meta.label.startsWith(SWITCHED_LABEL)
      ? `Partly switched to ${p.meta.label.slice(SWITCHED_LABEL.length)}`
      : p.meta.label
  commitTokens(next, { ...p.meta, label }, next, partial ? undefined : p.guidelines)
  p.onApplied?.()
  useDsEditor.getState().setProposal(null)
}

/** Change the system directly from a prompt (no review). Returns the AI's summary. */
export async function changeByPrompt(
  request: string,
  section?: TokenSection,
  signal?: AbortSignal,
): Promise<string> {
  const p = await proposeChange(request, section, signal)
  commitTokens(p.after, p.meta)
  return p.summary ?? ''
}

/** N variants of the whole system or one section (shown as candidate groups). */
export function exploreVariants(request: string, section?: TokenSection): Promise<VariantGroupId> {
  return generateDesignSystemVariants(request, section)
}

/** Applies a candidate (sanitised) and resolves its group. */
export function applyCandidate(groupId: VariantGroupId, candidateId: string): void {
  const g = ds().variantGroups.find((x) => x.id === groupId)
  const c = g?.candidates.find((x) => x.id === candidateId)
  if (!c) return
  commitTokens(structuredClone(c.tokens), { label: c.label, source: 'variant' })
  useProject
    .getState()
    .updateDesignSystemGroup(groupId, { status: 'resolved', chosenCandidateId: candidateId })
}

/** A candidate as a proposal, to compare before and after and pick parts of it. */
export function candidateProposal(groupId: VariantGroupId, candidateId: string): Proposal | null {
  const g = ds().variantGroups.find((x) => x.id === groupId)
  const c = g?.candidates.find((x) => x.id === candidateId)
  if (!g || !c) return null
  return {
    title: c.label,
    source: `Option from "${g.prompt || 'explore'}"`,
    summary: c.rationale,
    before: structuredClone(ds().tokens),
    after: previewTokensFor(c.tokens),
    meta: { label: c.label, source: 'variant' },
    onApplied: () =>
      useProject
        .getState()
        .updateDesignSystemGroup(groupId, { status: 'resolved', chosenCandidateId: candidateId }),
  }
}

/** A preset as a proposal. */
export function presetProposal(id: string): Proposal | null {
  const preset = getPreset(id)
  if (!preset) return null
  return {
    title: `${preset.name} preset`,
    source: preset.description,
    before: structuredClone(ds().tokens),
    after: normalizeTokens(preset.tokens, ds().tokens),
    meta: { label: `${preset.name} preset`, source: 'preset' },
  }
}

/** Review a system's visual tokens and, for library entries, its design rules. */
export function savedSystemProposal(system: DesignSystem, includeGuidelines = false): Proposal {
  const label = systemLabel(system)
  const own = normalizeTokens(system.tokens, system.tokens)
  const after = keepUsedColors(own)
  const kept = Object.keys(after.colors).filter((name) => !(name in own.colors))
  const guidelineTexts = (guidelines: DesignGuideline[]) => guidelines.map((g) => g.text)
  const guidelinesChanged =
    includeGuidelines &&
    JSON.stringify(guidelineTexts(system.guidelines)) !==
      JSON.stringify(guidelineTexts(ds().guidelines))
  return {
    ...(guidelinesChanged && { guidelines: structuredClone(system.guidelines) }),
    title: label,
    source: 'Saved design system',
    ...(kept.length ? { summary: `Keeps colours your screens still use: ${kept.join(', ')}` } : {}),
    before: structuredClone(ds().tokens),
    after,
    meta: { label: `${SWITCHED_LABEL}${label}`, source: 'preset' },
  }
}

/** Regenerate: a fresh set of options with the same prompt and scope. */
export function regenerateGroup(groupId: VariantGroupId): void {
  const g = ds().variantGroups.find((x) => x.id === groupId)
  if (!g) return
  dismissGroup(groupId)
  void exploreVariants(g.prompt, g.scope.kind === 'section' ? g.scope.section : undefined)
}

export function dismissGroup(groupId: VariantGroupId): void {
  useProject.getState().updateDesignSystemGroup(groupId, { status: 'resolved' })
}

/** Candidate tokens made safe for previews (AI output may be partial). */
export function previewTokensFor(tokens: DesignTokens): DesignTokens {
  return normalizeTokens(tokens, ds().tokens)
}

export async function importFromUrl(url: string): Promise<SiteImportResult> {
  const site = await fetchSite(url)
  return importFromSite(site, ds().tokens)
}

export function importFromPastedSource(html: string, css = ''): SiteImportResult {
  return importFromSite({ html, css: css ? [css] : [] }, ds().tokens)
}

/** An import (site or file) as a proposal to review before applying. */
export function importProposal(
  title: string,
  tokens: DesignTokens,
  source: string,
  guidelines: string[] = [],
): Proposal {
  return {
    title,
    source,
    before: structuredClone(ds().tokens),
    after: normalizeTokens(tokens, ds().tokens),
    meta: { label: title, source: 'import' },
    onApplied: guidelines.length ? () => addGuidelines(guidelines) : undefined,
  }
}

/** Parses DESIGN.md or a tokens JSON file without applying it. */
export function parseDesignFile(text: string): ReturnType<typeof importDesignMd> {
  const trimmed = text.trim()
  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed)
      const tokens = json && typeof json === 'object' && 'tokens' in json ? json.tokens : json
      return {
        tokens: normalizeTokens(tokens, ds().tokens),
        guidelines: [],
        source: 'tokens',
        found: [],
      }
    } catch {
      /* fall through to markdown */
    }
  }
  return importDesignMd(text, ds().tokens)
}

/** Applies an imported design file: tokens, plus any new guidelines. */
export function applyDesignFile(result: ReturnType<typeof importDesignMd>): void {
  commitTokens(result.tokens, {
    label: result.name ? `Imported ${result.name}` : 'Imported file',
    source: 'import',
  })
  addGuidelines(result.guidelines)
}

/** Adds guidelines that aren't there yet (case-insensitive). */
export function addGuidelines(texts: string[]): void {
  const result = { guidelines: texts }
  const existing = ds().guidelines
  const known = new Set(existing.map((g) => g.text.trim().toLowerCase()))
  const added = result.guidelines
    .filter((t) => !known.has(t.trim().toLowerCase()))
    .map((text, i) => ({ id: `g_${Date.now().toString(36)}_${i}`, text }))
  if (added.length)
    useProject.getState().updateDesignSystem({ guidelines: [...existing, ...added] })
}

export function designMdText(): string {
  return exportDesignMd(ds())
}

const enc = (s: string) => new TextEncoder().encode(s)

export async function saveDesignMd(): Promise<string | null> {
  return getBridge().files.saveAs('DESIGN.md', enc(designMdText()), 'text/markdown')
}

export async function saveTokensJson(): Promise<string | null> {
  return getBridge().files.saveAs(
    'design-tokens.json',
    enc(JSON.stringify(ds().tokens, null, 2)),
    'application/json',
  )
}

export async function saveThemeCss(): Promise<string | null> {
  return getBridge().files.saveAs(
    'theme.css',
    enc(`@import "tailwindcss";\n\n${tokensToThemeCss(ds().tokens)}\n`),
    'text/css',
  )
}

export function setGuidelines(texts: string[]): void {
  const existing = ds().guidelines
  useProject.getState().updateDesignSystem({
    guidelines: texts.map((text, i) => ({
      id: existing[i]?.id ?? `g_${Date.now().toString(36)}_${i}`,
      text,
    })),
  })
}
