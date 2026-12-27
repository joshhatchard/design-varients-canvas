import * as engine from '@shared/ai/engine'
import { parseElements, type ParsedScreen } from '@shared/ai/parse'
import { elementVariantPrompt } from '@shared/ai/prompts'
import {
  describeElement,
  getElementHtml,
  normalizeScreenHtml,
  replaceElement,
} from '@shared/html/element-ids'
import { mergeSection } from '@shared/design-system/css'
import { appendSections } from '@shared/html/sections'
import { isBlankPage } from '@shared/html/edit'
import { isMicroflow } from '@shared/types'
import { MICROFLOW_PATTERNS } from '@shared/microflows/templates'
import type {
  AIImageInput,
  ElementId,
  RemixPick,
  Screen,
  ScreenId,
  TokenSection,
  Variant,
  VariantGroup,
  VariantGroupId,
  VariantId,
  VariantScope,
  VariantSource,
} from '@shared/types'
import { listSections, mixSections } from '../features/variants/mix'
import { runAI } from './ai-runner'
import { SCREEN_GAP, currentVariant, useProject } from './project-store'
import { useSettings } from './settings-store'
import { useUI } from './ui-store'
import { emit } from '../lib/event-bus'

/**
 * Orchestration: turns user intents into engine calls and store updates.
 * This is the seam between UI features and the AI engine; UI calls these,
 * never the engine directly.
 */

const controllers = new Map<VariantGroupId, AbortController>()

/** How many variants each request makes: Settings › Generation (default 3), clamped to 1..8. */
export function getVariantCount(): number {
  const n = Number(useSettings.getState().settings.variantCount)
  return Number.isFinite(n) ? Math.min(8, Math.max(1, Math.round(n))) : 3
}
const variantCount = getVariantCount

const project = () => {
  const p = useProject.getState().project
  if (!p) throw new Error('No project open')
  return p
}
const findScreen = (id: ScreenId): Screen | undefined => project().screens.find((s) => s.id === id)
const findGroup = (screen: Screen | undefined, id: VariantGroupId): VariantGroup | undefined =>
  screen?.variantGroups.find((g) => g.id === id)
const toError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)))
const isOpen = (g: VariantGroup) => g.status === 'generating' || g.status === 'open'

/** Group prompts made by "more like this" start with this, so regenerate can repeat them. */
export const MORE_LIKE_PREFIX = 'More like'

/** What "more like this" varies, one per sibling, so siblings differ a little but not a lot. */
export const SIMILAR_NUDGES = [
  'spacing, padding and alignment',
  'typography weight, size and hierarchy',
  'how colour and emphasis are used (design-system tokens only)',
  'imagery, icons and illustration treatment',
  'button, card and border styling',
  'the order and rhythm of the content',
  'the wording of headings and buttons',
  'density: slightly tighter or roomier',
]

/**
 * Options callers (chat, inspect) can pass to any generation:
 * - images: reference images the AI should use for layout and mood;
 * - signal: the caller's own Stop. Aborting it cancels the work, the same as
 *   cancelGroup for variant groups.
 */
export interface GenerationOptions {
  images?: AIImageInput[]
  signal?: AbortSignal
}

/** For a microflow, what an edit needs to keep its interaction working: frame size and script. */
function microflowArgs(
  screen: Screen | undefined,
  v: Variant | undefined,
): { microflow?: { width: number; height: number }; script?: string } {
  if (!screen || !isMicroflow(screen)) return {}
  return {
    microflow: { width: screen.frame.width, height: screen.frame.height },
    ...(v?.script ? { script: v.script } : {}),
  }
}

/** Engine options from GenerationOptions (reference images, when there are any). */
function engineExtras(opts: GenerationOptions): { images?: AIImageInput[]; plan?: false } {
  // Faster drafts skip the planning call: one fewer round trip before variants start.
  const fast = useSettings.getState().settings.generationSpeed === 'fast'
  return {
    ...(opts.images?.length ? { images: opts.images } : {}),
    ...(fast ? { plan: false as const } : {}),
  }
}

export function cancelGroup(groupId: VariantGroupId): void {
  controllers.get(groupId)?.abort()
}

type Result = ParsedScreen | Error

/**
 * Shared driver for every variant group: creates the group with N pending
 * variants, runs the batch, writes each result (or its error) into its
 * variant, and settles the group's status. Streaming partials show live.
 */
async function runGroup(args: {
  screenId: ScreenId
  scope: VariantScope
  prompt: string
  count: number
  source: (index: number) => VariantSource
  remix?: RemixPick[]
  fallbackLabel: (index: number) => string
  run: (
    signal: AbortSignal,
    onPartial: (index: number, partial: ParsedScreen | null) => void,
    /** The planner's directions, as soon as they're known: names and ideas show before any code. */
    onPlan: (plans: { name: string; idea: string }[]) => void,
  ) => Promise<Result[]>
  /** Turns one model result into the variant's full screen HTML. */
  toScreenHtml: (r: ParsedScreen) => string
  /** A microflow option's prototype script (absent: none). */
  toScript?: (r: ParsedScreen) => string | undefined
  /** The caller's Stop; aborting it cancels the group. */
  signal?: AbortSignal
}): Promise<VariantGroupId> {
  const { screenId } = args
  const { groupId, variantIds } = useProject.getState().startVariantGroup({
    screenId,
    scope: args.scope,
    prompt: args.prompt,
    count: args.count,
    source: args.source,
    remix: args.remix,
  })
  const ac = new AbortController()
  controllers.set(groupId, ac)
  const stop = () => ac.abort()
  if (args.signal?.aborted) ac.abort()
  else args.signal?.addEventListener('abort', stop, { once: true })
  emit({ type: 'canvas/focus-group', screenId, groupId })
  const update = (i: number, patch: Partial<Omit<Variant, 'id' | 'screenId'>>) =>
    useProject.getState().updateVariant(screenId, variantIds[i]!, patch)
  const setStatus = (s: VariantGroup['status']) =>
    useProject.getState().setGroupStatus(screenId, groupId, s)

  try {
    const results = await args.run(
      ac.signal,
      (i, partial) => {
        if (partial?.html && !ac.signal.aborted)
          update(i, {
            status: 'streaming',
            html: partial.html,
            label: partial.name ?? args.fallbackLabel(i),
          })
      },
      (plans) => {
        if (ac.signal.aborted) return
        plans.forEach((p, i) => {
          if (i < variantIds.length) update(i, { label: p.name, rationale: p.idea, planned: true })
        })
      },
    )
    if (ac.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
    let ok = 0
    variantIds.forEach((_, i) => {
      const r = results[i]
      if (!r || r instanceof Error)
        return update(i, { status: 'error', error: r?.message ?? 'No result came back' })
      try {
        const script = args.toScript?.(r)
        update(i, {
          status: 'ready',
          html: args.toScreenHtml(r),
          label: r.name ?? args.fallbackLabel(i),
          rationale: r.rationale,
          ...(script ? { script } : {}),
        })
        ok++
      } catch (err) {
        update(i, { status: 'error', error: toError(err).message })
      }
    })
    setStatus(ok ? 'open' : 'error')
  } catch (e) {
    const aborted = ac.signal.aborted
    const screen = findScreen(screenId)
    variantIds.forEach((id, i) => {
      const v = screen?.variants.find((x) => x.id === id)
      if (v && v.status !== 'ready')
        update(i, { status: 'error', error: aborted ? 'Cancelled' : toError(e).message })
    })
    setStatus(aborted ? 'cancelled' : 'error')
    if (!aborted) emit({ type: 'toast', level: 'error', message: toError(e).message })
  } finally {
    controllers.delete(groupId)
    args.signal?.removeEventListener('abort', stop)
  }
  return groupId
}

/** Generate N whole-screen variants (new screen or a fresh take on an existing one). */
export async function generateScreenVariants(
  screenId: ScreenId,
  request: string,
  opts: GenerationOptions = {},
): Promise<VariantGroupId> {
  // Variants of a microflow with something in it are other ways the interaction could work.
  const screen = findScreen(screenId)
  const base = currentVariant(screen)
  if (isMicroflow(screen) && base?.html && !isBlankPage(base.html)) {
    const id = await tryMicroflowWays(screenId, request, opts)
    if (id) return id
  }
  const count = variantCount()
  return runGroup({
    signal: opts.signal,
    screenId,
    scope: { kind: 'screen' },
    prompt: request,
    count,
    source: () => ({ kind: 'generate', prompt: request }),
    fallbackLabel: (i) => `Variant ${i + 1}`,
    run: (signal, onPartial, onPlan) =>
      engine.generateScreenVariants({
        runner: runAI,
        project: project(),
        screen: findScreen(screenId)!,
        request,
        count,
        signal,
        onPlan,
        onProgress: ({ index, partial }) => onPartial(index, partial),
        ...engineExtras(opts),
      }),
    toScreenHtml: (r) => normalizeScreenHtml(r.html),
    // A new microflow from a description: each option is a working prototype.
    ...(isMicroflow(screen) ? { toScript: (r: ParsedScreen) => r.script } : {}),
  })
}

/**
 * Add new sections to an existing screen, as N options. The current page stays
 * exactly as it is; each option is the page plus a different take on the new
 * sections, so picking one keeps the hero (and everything else) unchanged.
 * With no current version yet, falls back to whole-screen variants.
 */
export async function extendScreenVariants(
  screenId: ScreenId,
  request: string,
  opts: GenerationOptions = {},
): Promise<VariantGroupId> {
  const screen = findScreen(screenId)
  const base = currentVariant(screen)
  if (!screen || !base?.html) return generateScreenVariants(screenId, request, opts)
  const count = variantCount()
  const withNew = (fragment: string) => {
    try {
      return appendSections(base.html, fragment)
    } catch {
      return base.html
    }
  }
  return runGroup({
    signal: opts.signal,
    screenId,
    scope: { kind: 'screen' },
    prompt: request,
    count,
    source: () => ({ kind: 'edit', prompt: request, parentVariantId: base.id }),
    fallbackLabel: (i) => `Option ${i + 1}`,
    run: (signal, onPartial) =>
      engine.extendScreenVariants({
        runner: runAI,
        project: project(),
        screen,
        baseHtml: base.html,
        request,
        count,
        signal,
        onProgress: ({ index, partial }) =>
          onPartial(index, partial?.html ? { ...partial, html: withNew(partial.html) } : null),
        ...engineExtras(opts),
      }),
    toScreenHtml: (r) => appendSections(base.html, r.html),
  })
}

/** How many options "Try 3 ways" makes. */
export const MICROFLOW_WAY_COUNT = 3
/** Group prompt when "Try 3 ways" is pressed without a description. */
export const MICROFLOW_WAYS_PROMPT = 'Other ways this interaction could work'

/**
 * "Try 3 ways" on a microflow: three versions of its content, each built
 * around a different interaction pattern (hover overlay, bottom tabs,
 * carousel...), side by side as a variant group. Picking one makes it the
 * microflow's current version. Any open group on the screen is closed first.
 * Returns null when the screen isn't a microflow with content.
 */
export async function tryMicroflowWays(
  screenId: ScreenId,
  request = '',
  opts: GenerationOptions = {},
): Promise<VariantGroupId | null> {
  const screen = findScreen(screenId)
  const base = currentVariant(screen)
  if (!screen || !isMicroflow(screen) || !base?.html || isBlankPage(base.html)) return null
  closeOtherOpenGroups(screenId)
  const ask = request.trim()
  return runGroup({
    signal: opts.signal,
    screenId,
    scope: { kind: 'screen' },
    prompt: ask || MICROFLOW_WAYS_PROMPT,
    count: MICROFLOW_WAY_COUNT,
    source: () => ({
      kind: 'edit',
      prompt: ask || MICROFLOW_WAYS_PROMPT,
      parentVariantId: base.id,
    }),
    fallbackLabel: (i) => `Way ${i + 1}`,
    run: (signal, onPartial) =>
      engine.generateMicroflowWays({
        runner: runAI,
        project: project(),
        screen,
        html: base.html,
        request: ask,
        count: MICROFLOW_WAY_COUNT,
        signal,
        onProgress: ({ index, partial }) => onPartial(index, partial),
      }),
    toScreenHtml: (r) => normalizeScreenHtml(r.html),
    toScript: (r) => r.script,
  })
}

/** Add a new screen by prompt, then generate its variants. */
export async function addScreenByPrompt(
  name: string,
  request: string,
  opts: GenerationOptions = {},
): Promise<ScreenId> {
  const id = useProject
    .getState()
    .addScreen({ name, device: useSettings.getState().settings.defaultDevice })
  emit({ type: 'canvas/focus-screen', screenId: id })
  void generateScreenVariants(id, request, opts)
  return id
}

/**
 * N variants of one element or section. Each option is stored as a full-screen
 * variant with just that subtree swapped, so it previews in place; picking it
 * drops the subtree back into the page (see applyVariant).
 * `opts.baseVariantId` defaults to the screen's current version.
 */
export async function generateElementVariants(
  screenId: ScreenId,
  elementId: ElementId,
  request: string,
  opts: GenerationOptions & { baseVariantId?: VariantId } = {},
): Promise<VariantGroupId | null> {
  const { baseVariantId } = opts
  const screen = findScreen(screenId)
  const base = baseVariantId
    ? screen?.variants.find((v) => v.id === baseVariantId)
    : currentVariant(screen)
  if (!screen || !base?.html || !getElementHtml(base.html, elementId)) return null
  const count = variantCount()
  return runGroup({
    signal: opts.signal,
    screenId,
    scope: { kind: 'element', elementId },
    prompt: request,
    count,
    source: () => ({ kind: 'element', prompt: request, parentVariantId: base.id, elementId }),
    fallbackLabel: (i) => `Option ${i + 1}`,
    run: (signal) =>
      engine.generateElementVariants({
        runner: runAI,
        project: project(),
        screenHtml: base.html,
        elementId,
        request,
        count,
        signal,
        ...engineExtras(opts),
      }),
    toScreenHtml: (r) => replaceElement(base.html, elementId, r.html),
    // Only a subtree changes: a microflow keeps its prototype.
    toScript: () => base.script,
  })
}

/**
 * An element option's subtree dropped into the page as it is now, when the
 * screen changed since the options were made. Null when the option's own HTML
 * is already right.
 */
function mergeIntoCurrent(screen: Screen, group: VariantGroup, v: Variant): string | null {
  const current = screen.variants.find((x) => x.id === screen.currentVariantId)
  if (
    group.scope.kind !== 'element' ||
    v.source.kind !== 'element' ||
    !current ||
    current.id === v.source.parentVariantId ||
    current.id === v.id
  )
    return null
  const { elementId } = group.scope
  const subtree = getElementHtml(v.html, elementId)
  return subtree && getElementHtml(current.html, elementId)
    ? replaceElement(current.html, elementId, subtree)
    : null
}

/**
 * Pick an option from a group and make it the screen. For element options the
 * chosen subtree drops back into the page as it is now: if the screen changed
 * since the options were made (another pick, an edit), the subtree is merged
 * into the current version as a new version instead of rolling those changes back.
 * Returns the id of the version that is now current.
 */
export function applyVariant(
  screenId: ScreenId,
  groupId: VariantGroupId,
  variantId: VariantId,
): VariantId | null {
  const screen = findScreen(screenId)
  const group = findGroup(screen, groupId)
  const v = screen?.variants.find((x) => x.id === variantId)
  if (!screen || !group || !v || v.status !== 'ready') return null
  const store = useProject.getState()
  store.pickVariant(screenId, groupId, variantId)
  const merged = mergeIntoCurrent(screen, group, v)
  if (merged !== null && group.scope.kind === 'element')
    return store.commitVariant(screenId, {
      label: v.label,
      html: merged,
      rationale: v.rationale,
      source: {
        kind: 'element',
        prompt: group.prompt,
        parentVariantId: screen.currentVariantId!,
        elementId: group.scope.elementId,
      },
    })
  return variantId
}

/** Make any earlier ready version the screen again (history). */
export function restoreVariant(screenId: ScreenId, variantId: VariantId): boolean {
  const v = findScreen(screenId)?.variants.find((x) => x.id === variantId)
  if (!v || v.status !== 'ready') return false
  useProject.getState().setCurrentVariant(screenId, variantId)
  return true
}

/** Close a group without picking (stops it if it is still generating). */
export function dismissGroup(screenId: ScreenId, groupId: VariantGroupId): void {
  cancelGroup(groupId)
  const g = findGroup(findScreen(screenId), groupId)
  if (g && g.status !== 'resolved')
    useProject.getState().setGroupStatus(screenId, groupId, 'cancelled')
}

/** Bring a dismissed or picked group back onto the canvas to choose again. */
export function reopenGroup(screenId: ScreenId, groupId: VariantGroupId): boolean {
  const screen = findScreen(screenId)
  const g = findGroup(screen, groupId)
  if (!screen || !g || g.status === 'generating') return false
  const hasReady = g.variantIds.some(
    (id) => screen.variants.find((v) => v.id === id)?.status === 'ready',
  )
  if (!hasReady) return false
  screen.variantGroups
    .filter((x) => x.id !== groupId && isOpen(x))
    .forEach((x) => dismissGroup(screenId, x.id))
  useProject.getState().setGroupStatus(screenId, groupId, 'open')
  emit({ type: 'canvas/focus-group', screenId, groupId })
  return true
}

function closeOtherOpenGroups(screenId: ScreenId): void {
  findScreen(screenId)
    ?.variantGroups.filter(isOpen)
    .forEach((g) => dismissGroup(screenId, g.id))
}

/**
 * Close the options on show to make new ones from them. The returned step runs
 * once the new group settles: if it was cancelled or failed, the options it
 * replaced come back, so stopping never leaves the user with nothing.
 */
function replaceOpenGroup(screenId: ScreenId): (made: VariantGroupId) => VariantGroupId {
  const previous = findScreen(screenId)
    ?.variantGroups.filter((g) => g.status === 'open')
    .at(-1)?.id
  closeOtherOpenGroups(screenId)
  return (made) => {
    const screen = useProject.getState().project?.screens.find((s) => s.id === screenId)
    const status = findGroup(screen, made)?.status
    if (status === 'error')
      emit({
        type: 'toast',
        level: 'error',
        message: 'The new variants didn’t come back. Try again in a moment.',
      })
    if (
      previous &&
      (status === 'cancelled' || status === 'error') &&
      findGroup(screen, previous)?.status === 'cancelled' &&
      !screen?.variantGroups.some(isOpen)
    )
      reopenGroup(screenId, previous)
    return made
  }
}

/**
 * "More like this": N close siblings of one variant. Element options vary only
 * that element; page variants vary details of the whole page. The new group
 * replaces any open group on the screen (the old one stays in history).
 */
export async function moreLikeThis(
  screenId: ScreenId,
  variantId: VariantId,
): Promise<VariantGroupId | null> {
  const screen = findScreen(screenId)
  const v = screen?.variants.find((x) => x.id === variantId)
  if (!screen || !v || v.status !== 'ready' || !v.html) return null
  const origin = screen.variantGroups.find((g) => g.variantIds.includes(variantId))
  const elementId =
    origin?.scope.kind === 'element'
      ? origin.scope.elementId
      : v.source.kind === 'element'
        ? v.source.elementId
        : undefined
  const count = variantCount()
  const prompt = `${MORE_LIKE_PREFIX} “${v.label}”`
  const flowArgs = microflowArgs(findScreen(screenId), v)
  const nudge = (i: number) => SIMILAR_NUDGES[i % SIMILAR_NUDGES.length]!
  const settle = replaceOpenGroup(screenId)

  const elementHtml = elementId ? getElementHtml(v.html, elementId) : null
  if (elementId && elementHtml) {
    return runGroup({
      screenId,
      scope: { kind: 'element', elementId },
      prompt,
      count,
      source: () => ({ kind: 'element', prompt, parentVariantId: v.id, elementId }),
      fallbackLabel: (i) => `Option ${i + 1}`,
      run: (signal) =>
        Promise.all(
          Array.from({ length: count }, async (_, i): Promise<Result> => {
            try {
              const text = await runAI(
                elementVariantPrompt({
                  project: project(),
                  screenHtml: v.html,
                  elementHtml,
                  request: `More like this version: keep its structure, content and feel, and vary only ${nudge(i)}.`,
                  direction: `a close sibling of the current version that changes only ${nudge(i)}`,
                }),
                { signal },
              )
              const parsed = parseElements(text)[0]
              if (!parsed?.html) throw new Error('Model returned no <element> block')
              return parsed
            } catch (e) {
              return toError(e)
            }
          }),
        ),
      toScreenHtml: (r) => replaceElement(v.html, elementId, r.html),
      toScript: () => v.script,
    }).then(settle)
  }

  return runGroup({
    screenId,
    scope: { kind: 'screen' },
    prompt,
    count,
    source: () => ({ kind: 'edit', prompt, parentVariantId: v.id }),
    fallbackLabel: (i) => `Variant ${i + 1}`,
    run: (signal) =>
      Promise.all(
        Array.from({ length: count }, (_, i) =>
          engine
            .editScreen({
              runner: runAI,
              project: project(),
              html: v.html,
              request: `Make a close sibling of this design: keep its layout, sections, content and overall look, and vary only ${nudge(i)}.`,
              signal,
              ...flowArgs,
            })
            .catch(toError),
        ),
      ),
    toScreenHtml: (r) => normalizeScreenHtml(r.html, { previous: v.html }),
    // A microflow sibling keeps its prototype unless the model rewrote it.
    toScript: (r) => r.script ?? v.script,
  }).then(settle)
}

/**
 * "Remix": N new options built from what the user liked in two or more options
 * of a group ("the hero from A, the pricing from B"). Element options remix just
 * that element. The new group replaces the one it came from, which stays in
 * history. Returns null when fewer than two of the picks can be used.
 */
export async function remixVariants(
  screenId: ScreenId,
  groupId: VariantGroupId,
  remix: RemixPick[],
): Promise<VariantGroupId | null> {
  const screen = findScreen(screenId)
  const g = findGroup(screen, groupId)
  if (!screen || !g || isMicroflow(screen)) return null
  const elementId = g.scope.kind === 'element' ? g.scope.elementId : null
  const parts = remix.flatMap(({ variantId, keep }) => {
    const v = screen.variants.find((x) => x.id === variantId)
    if (v?.status !== 'ready') return []
    const html = elementId ? getElementHtml(v.html, elementId) : v.html
    return html ? [{ v, keep, html }] : []
  })
  if (parts.length < 2) return null
  const base = parts[0]!.v
  const prompt = `Remix of ${parts.map((p) => `“${p.v.label}”`).join(' + ')}`
  const request = [
    'Remix these earlier options into something new. Keep what the user liked about each, blend it into one coherent design, and explore different ways to do the rest.',
    ...parts.map((p) => `From “${p.v.label}”, keep: ${p.keep}\nIts html:\n${p.html}`),
  ].join('\n\n')
  const count = variantCount()
  const settle = replaceOpenGroup(screenId)
  const shared = { screenId, scope: g.scope, prompt, count, remix }

  if (elementId)
    return runGroup({
      ...shared,
      source: () => ({ kind: 'element', prompt, parentVariantId: base.id, elementId }),
      fallbackLabel: (i) => `Option ${i + 1}`,
      run: (signal) =>
        engine.generateElementVariants({
          runner: runAI,
          project: project(),
          screenHtml: base.html,
          elementId,
          request,
          count,
          signal,
          ...engineExtras({}),
        }),
      toScreenHtml: (r) => replaceElement(base.html, elementId, r.html),
    }).then(settle)

  return runGroup({
    ...shared,
    source: () => ({ kind: 'edit', prompt, parentVariantId: base.id }),
    fallbackLabel: (i) => `Variant ${i + 1}`,
    run: (signal, onPartial, onPlan) =>
      engine.generateScreenVariants({
        runner: runAI,
        project: project(),
        screen,
        request,
        count,
        signal,
        onPlan,
        onProgress: ({ index, partial }) => onPartial(index, partial),
        ...engineExtras({}),
      }),
    toScreenHtml: (r) => normalizeScreenHtml(r.html),
  }).then(settle)
}

/** Run a group's request again as a new group; the old one is dismissed but kept in history. */
export async function regenerateGroup(
  screenId: ScreenId,
  groupId: VariantGroupId,
): Promise<VariantGroupId | null> {
  const screen = findScreen(screenId)
  const g = findGroup(screen, groupId)
  if (!screen || !g) return null
  if (g.remix) return remixVariants(screenId, groupId, g.remix)
  const first = screen.variants.find((v) => v.id === g.variantIds[0])
  const parent =
    first && (first.source.kind === 'element' || first.source.kind === 'edit')
      ? first.source.parentVariantId
      : undefined
  closeOtherOpenGroups(screenId)
  if (isMicroflow(screen) && g.scope.kind === 'screen' && !g.prompt.startsWith(MORE_LIKE_PREFIX)) {
    const again = await tryMicroflowWays(
      screenId,
      g.prompt === MICROFLOW_WAYS_PROMPT ? '' : g.prompt,
    )
    if (again) return again
  }
  if (g.prompt.startsWith(MORE_LIKE_PREFIX) && parent) {
    const parentReady = screen.variants.find((v) => v.id === parent)?.status === 'ready'
    if (parentReady) return moreLikeThis(screenId, parent)
  }
  if (g.scope.kind === 'element')
    return (
      (await generateElementVariants(screenId, g.scope.elementId, g.prompt)) ??
      generateElementVariants(screenId, g.scope.elementId, g.prompt, { baseVariantId: parent })
    )
  return generateScreenVariants(screenId, g.prompt)
}

/**
 * Run one option of a group again, in place (the per-option Regenerate). The
 * new take is asked to differ from its siblings. Cancelled with the group.
 */
export async function retryVariant(
  screenId: ScreenId,
  groupId: VariantGroupId,
  variantId: VariantId,
): Promise<boolean> {
  const screen = findScreen(screenId)
  const g = findGroup(screen, groupId)
  const v = screen?.variants.find((x) => x.id === variantId)
  if (!screen || !g || !v || !g.variantIds.includes(variantId) || controllers.has(groupId))
    return false
  const siblings = g.variantIds
    .filter((id) => id !== variantId)
    .map((id) => screen.variants.find((x) => x.id === id))
    .filter((x) => x?.status === 'ready')
    .map((x) => `“${x!.label}”`)
  const request = `${g.prompt || 'A fresh alternative'}${
    siblings.length ? `. Make it clearly different from these options: ${siblings.join(', ')}` : ''
  }`
  const store = useProject.getState()
  const update = (patch: Partial<Omit<Variant, 'id' | 'screenId'>>) =>
    useProject.getState().updateVariant(screenId, variantId, patch)
  const ac = new AbortController()
  controllers.set(groupId, ac)
  store.setGroupStatus(screenId, groupId, 'generating')
  update({ status: 'pending', error: undefined })
  try {
    let html: string
    let script: string | undefined
    let r: ParsedScreen | Error | undefined
    if (g.scope.kind === 'element') {
      const elementId = g.scope.elementId
      const parent = v.source.kind === 'element' ? v.source.parentVariantId : undefined
      const base = screen.variants.find((x) => x.id === parent) ?? currentVariant(screen)
      if (!base?.html) throw new Error('The version these options came from is gone')
      r = (
        await engine.generateElementVariants({
          runner: runAI,
          project: project(),
          screenHtml: base.html,
          elementId,
          request,
          count: 1,
          signal: ac.signal,
        })
      )[0]
      if (!r || r instanceof Error) throw r ?? new Error('No result came back')
      html = replaceElement(base.html, elementId, r.html)
      script = base.script
    } else if (isMicroflow(screen)) {
      // Another way: the first pattern none of the options (this one included) already is.
      const parent = v.source.kind === 'edit' ? v.source.parentVariantId : undefined
      const base = screen.variants.find((x) => x.id === parent) ?? currentVariant(screen)
      if (!base?.html) throw new Error('The version these options came from is gone')
      const taken = new Set(
        g.variantIds.map((id) => screen.variants.find((x) => x.id === id)?.label),
      )
      const pattern = MICROFLOW_PATTERNS.find((p) => !taken.has(p.name)) ?? MICROFLOW_PATTERNS[0]!
      r = (
        await engine.generateMicroflowWays({
          runner: runAI,
          project: project(),
          screen,
          html: base.html,
          request: g.prompt === MICROFLOW_WAYS_PROMPT ? '' : g.prompt,
          count: 1,
          patterns: [pattern],
          signal: ac.signal,
        })
      )[0]
      if (!r || r instanceof Error) throw r ?? new Error('No result came back')
      html = normalizeScreenHtml(r.html)
      script = r.script
    } else {
      r = (
        await engine.generateScreenVariants({
          runner: runAI,
          project: project(),
          screen: findScreen(screenId)!,
          request,
          count: 1,
          signal: ac.signal,
          onProgress: ({ partial }) => {
            if (partial?.html && !ac.signal.aborted)
              update({ status: 'streaming', html: partial.html })
          },
        })
      )[0]
      if (!r || r instanceof Error) throw r ?? new Error('No result came back')
      html = normalizeScreenHtml(r.html)
      if (isMicroflow(screen)) script = r.script
    }
    if (ac.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
    update({ status: 'ready', html, label: r.name ?? v.label, rationale: r.rationale, script })
    return true
  } catch (e) {
    update({ status: 'error', error: ac.signal.aborted ? 'Cancelled' : toError(e).message })
    return false
  } finally {
    controllers.delete(groupId)
    useProject.getState().setGroupStatus(screenId, groupId, 'open')
  }
}

/**
 * Each ready option in `variantIds` becomes its own screen ("Pricing A",
 * "Pricing C"…), in a row to the right of everything on the canvas. For an
 * element option that is the whole page with the option applied. The group is
 * closed as resolved.
 */
function keepAsScreens(
  screen: Screen,
  group: VariantGroup,
  variantIds: readonly VariantId[],
): ScreenId[] {
  const store = useProject.getState()
  const { width, height, y } = screen.frame
  let x = Math.max(...project().screens.map((s) => s.frame.x + s.frame.width)) + SCREEN_GAP
  const ids: ScreenId[] = []
  group.variantIds.forEach((id, i) => {
    const v = screen.variants.find((o) => o.id === id)
    if (v?.status !== 'ready' || !variantIds.includes(id)) return
    const newId = store.addScreen({
      name: `${screen.name} ${'ABCDEFGH'[i] ?? i + 1}`,
      device: screen.device,
      size: { width, height },
      at: { x, y },
    })
    store.commitVariant(newId, {
      label: v.label,
      html: mergeIntoCurrent(screen, group, v) ?? v.html,
      rationale: v.rationale,
      source: { kind: 'manual', parentVariantId: v.id },
    })
    ids.push(newId)
    x += width + SCREEN_GAP
  })
  if (ids.length) store.setGroupStatus(screen.id, group.id, 'resolved')
  return ids
}

/** "Keep all as pages": every ready option of a page group becomes its own screen. */
export function keepAllAsPages(screenId: ScreenId, groupId: VariantGroupId): ScreenId[] {
  const screen = findScreen(screenId)
  const g = findGroup(screen, groupId)
  if (!screen || !g || g.scope.kind !== 'screen') return []
  return keepAsScreens(screen, g, g.variantIds)
}

/**
 * Save the chosen options of a page or element group as separate frames. The
 * original screen stays as it is, unless it has no version of its own yet: then
 * it takes the first chosen option, so no frame is left showing an option that
 * wasn't chosen. Returns the screens that now show the chosen options.
 */
export function keepVariantsAsFrames(
  screenId: ScreenId,
  groupId: VariantGroupId,
  variantIds: readonly VariantId[],
): ScreenId[] {
  const screen = findScreen(screenId)
  const g = findGroup(screen, groupId)
  if (!screen || !g) return []
  if (screen.currentVariantId) return keepAsScreens(screen, g, variantIds)
  const first = g.variantIds.find(
    (id) => variantIds.includes(id) && screen.variants.find((v) => v.id === id)?.status === 'ready',
  )
  if (!first) return []
  applyVariant(screenId, groupId, first)
  const others = variantIds.filter((id) => id !== first)
  return [screenId, ...keepAsScreens(screen, g, others)]
}

/** One section picked for a mix: section `index` of variant `variantId`. */
export interface MixPick {
  variantId: VariantId
  index: number
}

/**
 * "Mix": a new version of the screen built from sections of several versions
 * (hero from A, pricing from B…). The first pick's version is the base, so its
 * page-level styling stays. The mix becomes the current version; the group it
 * came from, if any, closes as resolved. With `smooth`, the AI then evens out
 * spacing and styling between the borrowed sections (one direct edit).
 */
export async function mixVariants(
  screenId: ScreenId,
  picks: MixPick[],
  opts: GenerationOptions & {
    groupId?: VariantGroupId
    smooth?: boolean
    /** Names for the label, e.g. { var_a: 'A' }. */
    letters?: Partial<Record<VariantId, string>>
  } = {},
): Promise<VariantId | null> {
  const screen = findScreen(screenId)
  if (!screen || !picks.length) return null
  const versions = new Map(screen.variants.map((v) => [v.id, v]))
  const parts: string[] = []
  const used: string[] = []
  for (const p of picks) {
    const v = versions.get(p.variantId)
    const section = v?.status === 'ready' ? listSections(v.html)[p.index] : undefined
    if (!section) return null
    parts.push(section.html)
    used.push(`${section.name} from ${opts.letters?.[p.variantId] ?? v!.label}`)
  }
  const base = versions.get(picks[0]!.variantId)!
  const sources = [
    ...new Set(picks.map((p) => opts.letters?.[p.variantId] ?? versions.get(p.variantId)!.label)),
  ]
  const store = useProject.getState()
  const id = store.commitVariant(screenId, {
    label: `Mix of ${sources.join(' + ')}`,
    html: mixSections(base.html, parts),
    rationale: used.join(', '),
    source: { kind: 'manual', parentVariantId: base.id },
  })
  if (opts.groupId) {
    const g = findGroup(findScreen(screenId), opts.groupId)
    if (g && g.status !== 'resolved') store.setGroupStatus(screenId, opts.groupId, 'resolved')
  }
  if (opts.smooth) {
    await editScreen(
      screenId,
      'These sections were combined from different designs. Make them feel like one page: consistent spacing, heading sizes, corner radii and colour use. Keep every section, its content and its order.',
      opts,
    )
    return currentVariant(findScreen(screenId))?.id ?? id
  }
  return id
}

/** Direct edit of the current variant (no choice): becomes a new current variant. */
export async function editScreen(
  screenId: ScreenId,
  request: string,
  opts: GenerationOptions = {},
): Promise<void> {
  const screen = findScreen(screenId)
  const base = currentVariant(screen)
  if (!base) return void generateScreenVariants(screenId, request, opts)
  const r = await engine.editScreen({
    runner: runAI,
    project: project(),
    html: base.html,
    request,
    signal: opts.signal,
    ...microflowArgs(screen, base),
    ...engineExtras(opts),
  })
  if (opts.signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
  useProject.getState().commitVariant(screenId, {
    label: r.name ?? 'Edited',
    html: normalizeScreenHtml(r.html, { previous: base.html }),
    rationale: r.rationale,
    // A microflow edit that wrote no new script keeps the current one (commitVariant inherits).
    ...(r.script ? { script: r.script } : {}),
    source: { kind: 'edit', prompt: request, parentVariantId: base.id },
  })
}

/**
 * Small direct edit of one element ("make it bigger", "say Sign up instead"):
 * the engine returns id-addressed edits for that element only, so nothing
 * else on the screen is regenerated. The result becomes a new current version.
 */
export async function editElement(
  screenId: ScreenId,
  elementId: ElementId,
  request: string,
  opts: GenerationOptions = {},
): Promise<VariantId | null> {
  const screen = findScreen(screenId)
  const base = currentVariant(screen)
  if (!screen || !base?.html || !getElementHtml(base.html, elementId)) return null
  const r = await engine.editElement({
    runner: runAI,
    project: project(),
    screenHtml: base.html,
    elementId,
    request,
    signal: opts.signal,
    ...engineExtras(opts),
  })
  if (opts.signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
  const short = request.trim().replace(/\s+/g, ' ')
  return useProject.getState().commitVariant(screenId, {
    label: short ? `Edit: ${short.length > 40 ? `${short.slice(0, 39)}…` : short}` : 'Edited',
    html: normalizeScreenHtml(r.html, { previous: base.html }),
    rationale: r.violations.length ? `Off-system: ${r.violations.join('; ')}` : undefined,
    source: { kind: 'edit', prompt: request, parentVariantId: base.id },
  })
}

/** Variants of the whole design system or one section. */
export async function generateDesignSystemVariants(
  request: string,
  section?: TokenSection,
  opts: GenerationOptions = {},
): Promise<VariantGroupId> {
  const store = useProject.getState()
  const groupId = store.addDesignSystemGroup({
    scope: section ? { kind: 'section', section } : { kind: 'all' },
    prompt: request,
    candidates: [],
    status: 'generating',
  })
  let results: Awaited<ReturnType<typeof engine.generateDesignSystemCandidates>>
  try {
    results = await engine.generateDesignSystemCandidates({
      runner: runAI,
      project: project(),
      request,
      section,
      count: variantCount(),
      signal: opts.signal,
      ...engineExtras(opts),
    })
    if (opts.signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
  } catch (e) {
    useProject.getState().updateDesignSystemGroup(groupId, {
      status: 'error',
      error: opts.signal?.aborted ? 'Stopped' : toError(e).message,
    })
    throw e
  }
  const base = project().designSystem.tokens
  const candidates = results
    .filter((r): r is Exclude<typeof r, Error> => !(r instanceof Error))
    .map((r, i) => ({
      id: `cand_${i}`,
      label: r.label,
      rationale: r.rationale,
      tokens: section ? mergeSection(base, r.tokens, section) : r.tokens,
    }))
  useProject.getState().updateDesignSystemGroup(groupId, {
    candidates,
    status: candidates.length ? 'open' : 'error',
    error: candidates.length ? undefined : 'No candidates came back',
  })
  return groupId
}

export function pickDesignSystemCandidate(groupId: VariantGroupId, candidateId: string): void {
  const g = project().designSystem.variantGroups.find((x) => x.id === groupId)
  const c = g?.candidates.find((x) => x.id === candidateId)
  if (!c) return
  useProject.getState().setTokens(structuredClone(c.tokens))
  useProject
    .getState()
    .updateDesignSystemGroup(groupId, { status: 'resolved', chosenCandidateId: candidateId })
}

/** Chat entry point: record the message, classify, dispatch. */
export async function sendChat(text: string): Promise<void> {
  const store = useProject.getState()
  const sel = useUI.getState().selectedElement
  const screenIds = useUI.getState().selectedScreenIds
  const p = project()
  const selScreen = p.screens.find((s) => s.id === (sel?.screenId ?? screenIds[0]))
  const selDesc = sel
    ? `element ${sel.elementId} (${describeElement(currentVariant(selScreen)?.html ?? '', sel.elementId) ?? ''}) on screen "${selScreen?.name}"`
    : selScreen
      ? `screen "${selScreen.name}" (${selScreen.id})`
      : ''
  store.addMessage({
    role: 'user',
    content: text,
    context: sel
      ? { kind: 'element', screenId: sel.screenId, elementId: sel.elementId }
      : selScreen
        ? { kind: 'screen', screenId: selScreen.id }
        : { kind: 'project' },
  })
  const replyId = store.addMessage({
    role: 'assistant',
    content: '…',
    context: { kind: 'project' },
    status: 'streaming',
  })
  try {
    const intent = await engine.classifyIntent(runAI, {
      project: p,
      message: text,
      selection: selDesc,
      allowElementEdit: !!sel,
    })
    const say = (content: string, producedGroupId?: VariantGroupId) =>
      useProject.getState().updateMessage(replyId, { content, status: 'done', producedGroupId })
    switch (intent.kind) {
      case 'add-screen': {
        say(`Adding "${intent.name}" with ${variantCount()} variants to choose from.`)
        await addScreenByPrompt(intent.name, intent.request)
        break
      }
      case 'screen-variants': {
        say(`Making ${variantCount()} variants.`)
        const g = await generateScreenVariants(intent.screenId, intent.request)
        say(`Here are ${variantCount()} variants. Pick one on the canvas.`, g)
        break
      }
      case 'edit-screen':
        say('Updating the screen.')
        await editScreen(intent.screenId, intent.request)
        say('Done.')
        break
      case 'element-edit': {
        if (!sel) {
          say('Select an element on the canvas first, then ask again.')
          break
        }
        say('Editing that element.')
        await editElement(sel.screenId, sel.elementId, intent.request)
        say('Done.')
        break
      }
      case 'element-variants': {
        if (!sel) {
          say('Select an element on the canvas first, then ask again.')
          break
        }
        say(`Making ${variantCount()} options for that element.`)
        const g = await generateElementVariants(sel.screenId, sel.elementId, intent.request)
        say('Options are on the canvas.', g ?? undefined)
        break
      }
      case 'design-system': {
        say('Exploring design system options.')
        await generateDesignSystemVariants(intent.request, intent.section ?? undefined)
        useUI.getState().openDesignSystem(intent.section ?? undefined)
        say('Design system options are ready in the Design panel.')
        break
      }
      case 'reply':
        say(intent.text)
        break
    }
  } catch (e) {
    useProject
      .getState()
      .updateMessage(replyId, { content: `Something went wrong: ${String(e)}`, status: 'error' })
  }
}
