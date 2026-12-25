import { exportDesignMd, importDesignMd } from '@shared/design-system/designmd'
import { normalizeTokens } from '@shared/design-system/normalize'
import { getPreset } from '@shared/design-system/presets'
import { designSystemChangePrompt, parseDesignSystemChange } from '@shared/design-system/prompt'
import { tokensToThemeCss } from '@shared/design-system/css'
import { importFromSite, type SiteImportResult } from '@shared/design-system/site-import'
import type { DesignTokens, TokenSection, VariantGroupId } from '@shared/types'
import { emit } from '../../lib/event-bus'
import { getBridge } from '../../platform'
import { runAI } from '../../state/ai-runner'
import { generateDesignSystemVariants } from '../../state/generation'
import { useProject } from '../../state/project-store'
import { fetchSite } from './fetch-site'

/**
 * Design-system actions used by the panel and the editor. Every token write
 * goes through `applyTokens`, which sanitises, so whatever reaches the store
 * (and every screen's stylesheet) is complete and safe.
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

/** Edit a copy of the current tokens and apply it. */
export function patchTokens(edit: (draft: DesignTokens) => void): void {
  const draft = structuredClone(ds().tokens)
  edit(draft)
  applyTokens(draft)
}

export function applyPreset(id: string): void {
  const preset = getPreset(id)
  if (!preset) return
  applyTokens(structuredClone(preset.tokens))
  emit({ type: 'toast', level: 'info', message: `Applied the ${preset.name} preset` })
}

/** Change the system directly from a prompt (no variants). Returns the AI's summary. */
export async function changeByPrompt(
  request: string,
  section?: TokenSection,
  signal?: AbortSignal,
): Promise<string> {
  const before = ds().tokens
  const text = await runAI(designSystemChangePrompt({ ds: ds(), request, section }), { signal })
  const { tokens, summary } = parseDesignSystemChange(text, before, section)
  applyTokens(tokens)
  return summary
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
  applyTokens(structuredClone(c.tokens))
  useProject
    .getState()
    .updateDesignSystemGroup(groupId, { status: 'resolved', chosenCandidateId: candidateId })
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
  applyTokens(result.tokens)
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
