import { DV_ID_ATTR, isElementId } from '@shared/html/element-ids'
import type {
  ElementId,
  Project,
  Screen,
  ScreenId,
  Variant,
  VariantGroup,
  VariantGroupId,
} from '@shared/types'

/**
 * Pure helpers for the variants UX (no React, no stores) so they are easy to test.
 */

const LETTERS = 'ABCDEFGH'

/** "A", "B", "C"… for option i (falls back to a number past H). */
export function variantLetter(index: number): string {
  return LETTERS[index] ?? String(index + 1)
}

export function isOpenGroup(g: VariantGroup): boolean {
  return g.status === 'generating' || g.status === 'open'
}

/** The newest open group on a screen (matches canvas/layout.ts openGroup). */
export function openGroupOf(screen: Screen): VariantGroup | undefined {
  return [...screen.variantGroups].reverse().find(isOpenGroup)
}

/**
 * The group keyboard shortcuts and the tray act on: the selected screen's open
 * group, otherwise the most recently created open group anywhere.
 */
export function activeGroupFor(
  project: Project | null,
  selectedScreenIds: ScreenId[],
): { screen: Screen; group: VariantGroup } | null {
  if (!project) return null
  for (const id of selectedScreenIds) {
    const screen = project.screens.find((s) => s.id === id)
    const group = screen && openGroupOf(screen)
    if (screen && group) return { screen, group }
  }
  let best: { screen: Screen; group: VariantGroup } | null = null
  for (const screen of project.screens) {
    const group = openGroupOf(screen)
    if (group && (!best || group.createdAt >= best.group.createdAt)) best = { screen, group }
  }
  return best
}

export function groupVariants(screen: Screen, group: VariantGroup): Variant[] {
  return group.variantIds
    .map((id) => screen.variants.find((v) => v.id === id))
    .filter((v): v is Variant => !!v)
}

/**
 * Flip slots: 0 is the original (the screen's current version), 1..N the options.
 * Moves `dir` steps and wraps.
 */
export function cycleSlot(slot: number, optionCount: number, dir: 1 | -1): number {
  const n = optionCount + 1
  return (((slot + dir) % n) + n) % n
}

/** The slot a group shows in place before the user flips. */
export function defaultSlot(screen: Screen, group: VariantGroup): number {
  if (group.scope.kind === 'screen' && screen.currentVariantId) return 0
  const firstReady = groupVariants(screen, group).findIndex((v) => v.status === 'ready')
  return firstReady >= 0 ? firstReady + 1 : 0
}

export type HistoryEntry =
  | { kind: 'group'; group: VariantGroup; variants: Variant[]; at: string }
  | { kind: 'single'; variant: Variant; at: string }

/** Every group and every standalone version (edits, manual changes), newest first. */
export function buildHistory(screen: Screen): HistoryEntry[] {
  const inGroup = new Set(screen.variantGroups.flatMap((g) => g.variantIds))
  const entries: HistoryEntry[] = [
    ...screen.variantGroups.map((group): HistoryEntry => ({
      kind: 'group',
      group,
      variants: groupVariants(screen, group),
      at: group.createdAt,
    })),
    ...screen.variants
      .filter((v) => !inGroup.has(v.id) && v.status === 'ready')
      .map((variant): HistoryEntry => ({ kind: 'single', variant, at: variant.createdAt })),
  ]
  // Stable: later-added entries win ties so "newest first" holds within the same ms.
  return entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.at === b.e.at ? b.i - a.i : a.e.at < b.e.at ? 1 : -1))
    .map(({ e }) => e)
}

/** Past sets with something to pick, newest first; leaves out the set on show now. */
export function earlierGroups(screen: Screen): VariantGroup[] {
  const showing = openGroupOf(screen)
  return buildHistory(screen).flatMap((e) =>
    e.kind === 'group' &&
    e.group.id !== showing?.id &&
    e.group.status !== 'generating' &&
    e.variants.some((v) => v.status === 'ready')
      ? [e.group]
      : [],
  )
}

export function groupTitle(group: VariantGroup): string {
  const what = group.scope.kind === 'element' ? 'Element options' : 'Page variants'
  return group.prompt ? `${what} · “${group.prompt}”` : what
}

export const STATUS_LABEL: Record<VariantGroup['status'], string> = {
  generating: 'Generating',
  open: 'Choosing',
  resolved: 'Picked',
  cancelled: 'Dismissed',
  error: 'Failed',
}

const SECTION_TAGS = new Set(['section', 'header', 'footer', 'nav', 'aside', 'article', 'form'])

/**
 * The section an element sits in, so "vary this section" works from a click on
 * a button or heading: the nearest section-like ancestor (section, header,
 * footer, nav, aside, article, form), else the child of the screen root that
 * contains it. Returns the element itself when it already is one, or null when
 * the id isn't in the HTML.
 */
export function findSectionId(html: string, elementId: ElementId): ElementId | null {
  const body = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body
  const el = body.querySelector(`[${DV_ID_ATTR}="${elementId}"]`)
  if (!el) return null
  const root = body.firstElementChild
  let node: Element | null = el
  let topLevel: Element | null = null
  while (node && node !== body) {
    if (SECTION_TAGS.has(node.tagName.toLowerCase())) {
      const id = node.getAttribute(DV_ID_ATTR)
      if (isElementId(id)) return id
    }
    if (node.parentElement === root) topLevel = node
    node = node.parentElement
  }
  const id = (topLevel ?? el).getAttribute(DV_ID_ATTR)
  return isElementId(id) ? id : elementId
}

export function tagOf(html: string, elementId: ElementId): string | null {
  const body = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body
  return body.querySelector(`[${DV_ID_ATTR}="${elementId}"]`)?.tagName.toLowerCase() ?? null
}

/** "just now", "5 min ago", "3 h ago", or a date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(iso).toLocaleDateString()
}

export type { VariantGroupId }

const TAG_NAMES: Record<string, string> = {
  header: 'Header',
  nav: 'Nav',
  footer: 'Footer',
  aside: 'Sidebar',
  form: 'Form',
  button: 'Button',
  a: 'Link',
  img: 'Image',
  ul: 'List',
  ol: 'List',
  table: 'Table',
  h1: 'Heading',
  h2: 'Heading',
  h3: 'Heading',
  p: 'Text',
}

/**
 * A short human name for an element, for option labels ("Hero · A"): a
 * section holding the page's h1 is the Hero; otherwise a name from its tag.
 */
export function elementName(html: string, elementId: ElementId): string {
  const body = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body
  const el = body.querySelector(`[${DV_ID_ATTR}="${elementId}"]`)
  if (!el) return 'Element'
  const tag = el.tagName.toLowerCase()
  if ((tag === 'section' || tag === 'div' || tag === 'main') && el.querySelector('h1'))
    return 'Hero'
  if (TAG_NAMES[tag]) return TAG_NAMES[tag]
  const heading = el.querySelector('h2, h3')?.textContent?.trim()
  if (heading) return heading.length > 24 ? `${heading.slice(0, 23)}…` : heading
  return tag === 'section' ? 'Section' : tag.charAt(0).toUpperCase() + tag.slice(1)
}
