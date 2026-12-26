import type { AIImageInput, AIPurpose } from '../types/ai'
import type {
  DesignBrief,
  DesignSystemCandidate,
  DesignTokens,
  TokenSection,
} from '../types/design-system'
import { createDesignSystem, DEFAULT_TOKENS, EMPTY_BRIEF } from '../design-system/defaults'
import { normalizeTokens } from '../design-system/normalize'
import type { InterviewQuestion } from '../types/chat'
import type { ElementId, ScreenId } from '../types/ids'
import { PROJECT_SCHEMA_VERSION, type Project } from '../types/project'
import type { Screen } from '../types/screen'
import { DEVICE_SIZES, isMicroflow } from '../types/screen'
import { MICROFLOW_PATTERNS } from '../microflows/templates'
import { normalizePrototypeScript } from '../microflows/prototype'
import { getElementHtml } from '../html/element-ids'
import { applyEditOps, coerceEditOps, type EditOp, type EditResult } from './edits'
import {
  extractPrototypeScript,
  parseElements,
  parseJson,
  parseLooseHtml,
  parseScreens,
  parseSections,
  type ParsedScreen,
} from './parse'
import {
  VARIANT_DIRECTIONS,
  currentHtml,
  designSystemPrompt,
  directEditPrompt,
  editScreenPrompt,
  elementVariantPrompt,
  extendScreenPrompt,
  intentPrompt,
  interviewPrompt,
  microflowWayPrompt,
  type MicroflowPattern,
  planVariantsPrompt,
  repairTokensPrompt,
  screenVariantPrompt,
  screenshotToScreenPrompt,
  type ScreenshotMode,
  sharedChrome,
  type PlanTarget,
  type VariantPlan,
} from './prompts'
import { findTokenViolations } from './tokens'
import type { AIRunner } from './runner'

/**
 * The AI engine: provider-agnostic product logic on top of an AIRunner.
 *
 * Variants: a small planner call first writes N different briefs, then N
 * parallel single-variant runs (one per brief) stream independently. Without
 * the planner, one request for 3 variants tends to give 3 near-copies.
 * Callers (renderer/src/state/generation.ts) turn results into Variants /
 * VariantGroups in the store.
 */

export interface VariantProgress {
  index: number
  partial: ParsedScreen | null
}

export interface VariantOptions {
  signal?: AbortSignal
  onProgress?: (p: VariantProgress) => void
  /** Run the planner first (default true when count > 1). */
  plan?: boolean
  /** Called once the plans are known (or the fallback directions are used). */
  onPlan?: (plans: VariantPlan[]) => void
  /** One repair run when output breaks design-system rules (default true). */
  repair?: boolean
  /** Reference images from the user; sent to the planner and every generation. */
  images?: AIImageInput[]
}

/** Tag every run made through `runner` with what it is for (usage tracking). */
export function forPurpose(runner: AIRunner, purpose: AIPurpose): AIRunner {
  return (input, opts) => runner({ purpose, ...input }, opts)
}

const withImages = <T extends object>(input: T, images?: AIImageInput[]) =>
  images?.length ? { ...input, images } : input

const toError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)))

function isAbort(e: unknown, signal?: AbortSignal): boolean {
  return !!signal?.aborted || (e instanceof Error && e.name === 'AbortError')
}

/** After parallel runs: if the caller cancelled, reject instead of returning N errors. */
function throwIfAborted(signal?: AbortSignal) {
  return <T>(results: T): T => {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    return results
  }
}

function fallbackPlans(count: number): VariantPlan[] {
  return Array.from({ length: count }, (_, i) => {
    const d = VARIANT_DIRECTIONS[i % VARIANT_DIRECTIONS.length]!
    return { name: `Direction ${i + 1}`, idea: d, layout: 'your choice', distinct: d }
  })
}

function coercePlans(raw: unknown): VariantPlan[] {
  const list =
    raw && typeof raw === 'object' && Array.isArray((raw as { variants?: unknown }).variants)
      ? (raw as { variants: unknown[] }).variants
      : Array.isArray(raw)
        ? raw
        : []
  return list
    .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object')
    .map((v) => ({
      name: String(v.name ?? '').trim(),
      idea: String(v.idea ?? '').trim(),
      layout: String(v.layout ?? '').trim(),
      distinct: String(v.distinct ?? '').trim(),
    }))
    .filter((v) => v.name && (v.idea || v.layout))
}

/**
 * The planner step. Returns exactly `count` plans; tops up with fallback
 * directions if the model returned fewer, and falls back entirely on failure
 * (planning is an optimisation, never a reason to fail a generation).
 */
export async function planVariants(args: {
  runner: AIRunner
  project: Project
  target: PlanTarget
  subject: string
  request: string
  count: number
  signal?: AbortSignal
  images?: AIImageInput[]
}): Promise<{ plans: VariantPlan[]; planned: boolean }> {
  if (args.count <= 1) return { plans: fallbackPlans(args.count), planned: false }
  try {
    const p = planVariantsPrompt({ ...args, imageCount: args.images?.length })
    const text = await forPurpose(args.runner, 'plan')(
      withImages({ ...p, effort: 'low' as const, maxTokens: 4000 }, args.images),
      { signal: args.signal },
    )
    const plans = coercePlans(parseJson<unknown>(text)).slice(0, args.count)
    if (!plans.length) throw new Error('planner returned no plans')
    const fill = fallbackPlans(args.count).slice(plans.length)
    return { plans: [...plans, ...fill], planned: true }
  } catch (e) {
    if (isAbort(e, args.signal)) throw e
    return { plans: fallbackPlans(args.count), planned: false }
  }
}

/** Check a result against the design system and, if needed, ask once for a fix. */
async function enforceTokens(
  runner: AIRunner,
  project: Project,
  kind: 'screen' | 'element',
  result: ParsedScreen,
  repair: boolean,
  signal?: AbortSignal,
): Promise<ParsedScreen> {
  const tokens = project.designSystem.tokens
  const violations = findTokenViolations(result.html, tokens)
  if (!violations.length) return { ...result, violations: [] }
  if (!repair) return { ...result, violations }
  try {
    const text = await forPurpose(runner, 'repair')(
      repairTokensPrompt({ project, kind, html: result.html, violations }),
      {
        signal,
      },
    )
    const fixed = (kind === 'screen' ? parseScreens(text) : parseElements(text))[0]
    if (!fixed?.html || !fixed.complete) return { ...result, violations }
    const left = findTokenViolations(fixed.html, tokens)
    // Keep whichever is cleaner; never lose the name/rationale of the original.
    if (left.length >= violations.length) return { ...result, violations }
    return {
      ...result,
      html: fixed.html,
      violations: left,
    }
  } catch (e) {
    if (isAbort(e, signal)) throw e
    return { ...result, violations }
  }
}

function pickScreen(text: string): ParsedScreen | null {
  const parsed = parseScreens(text)[0]
  if (parsed?.html) return parsed
  return parseLooseHtml(text)
}

/**
 * A microflow answer: the screen block plus its prototype script (a ```js
 * block), taken out before the html is parsed. HTML-only answers still work
 * (the declarative vocabulary is the fallback).
 */
export function pickMicroflow(text: string): ParsedScreen | null {
  const { script, rest } = extractPrototypeScript(text)
  const parsed = pickScreen(rest)
  if (!parsed) return null
  const clean = normalizePrototypeScript(script)
  return clean ? { ...parsed, script: clean } : parsed
}

/** Streaming partial of a microflow answer (html only; the script comes at the end). */
function partialMicroflow(text: string): ParsedScreen | null {
  return parseScreens(extractPrototypeScript(text).rest)[0] ?? null
}

function pickElement(text: string): ParsedScreen | null {
  const parsed = parseElements(text)[0]
  if (parsed?.html) return parsed
  return parseLooseHtml(text)
}

export async function generateScreenVariants(
  args: {
    runner: AIRunner
    project: Project
    screen: Screen
    request: string
    count: number
  } & VariantOptions,
): Promise<(ParsedScreen | Error)[]> {
  const { runner, project, screen, signal } = args
  const others = project.screens.filter((s) => s.id !== screen.id).map((s) => s.name)
  const size = screen.device === 'custom' ? screen.frame : DEVICE_SIZES[screen.device]
  const { plans } =
    args.plan === false
      ? { plans: fallbackPlans(args.count) }
      : await planVariants({
          runner,
          project,
          target: 'screen',
          subject: `the "${screen.name}" screen, ${size.width}px wide${others.length ? `, in a product that also has ${others.join(', ')}` : ''}`,
          request: args.request,
          count: args.count,
          signal,
          images: args.images,
        })
  args.onPlan?.(plans)
  const chrome = sharedChrome(project, screen.id)
  const current = currentHtml(screen)
  const flow = isMicroflow(screen)
  return Promise.all(
    plans.map(async (plan, index) => {
      const p = screenVariantPrompt({
        project,
        screen,
        request: args.request,
        direction: plan,
        otherScreens: others,
        siblings: plans.filter((_, i) => i !== index).map((x) => x.name),
        chrome,
        current,
        imageCount: args.images?.length,
      })
      try {
        const text = await forPurpose(runner, 'screen')(withImages(p, args.images), {
          signal,
          onDelta: (t) =>
            args.onProgress?.({
              index,
              partial: flow ? partialMicroflow(t) : (parseScreens(t)[0] ?? null),
            }),
        })
        const parsed = flow ? pickMicroflow(text) : pickScreen(text)
        if (!parsed?.html) throw new Error('Model returned no <screen> block')
        return await enforceTokens(runner, project, 'screen', parsed, args.repair !== false, signal)
      } catch (e) {
        return toError(e)
      }
    }),
  ).then(throwIfAborted(signal))
}

/**
 * N options for NEW sections of an existing screen. Each result's html is only
 * the new sections; callers insert them with appendSections() so the existing
 * page (hero, nav, footer) is untouched.
 */
export async function extendScreenVariants(
  args: {
    runner: AIRunner
    project: Project
    screen: Screen
    /** The version being extended (usually the screen's current variant). */
    baseHtml: string
    request: string
    count: number
  } & VariantOptions,
): Promise<(ParsedScreen | Error)[]> {
  const { runner, project, screen, signal } = args
  const size = screen.device === 'custom' ? screen.frame : DEVICE_SIZES[screen.device]
  const { plans } =
    args.plan === false
      ? { plans: fallbackPlans(args.count) }
      : await planVariants({
          runner,
          project,
          target: 'sections',
          subject: `new sections for the "${screen.name}" screen (${size.width}px wide), which already has this content:\n${args.baseHtml}`,
          request: args.request,
          count: args.count,
          signal,
          images: args.images,
        })
  args.onPlan?.(plans)
  return Promise.all(
    plans.map(async (plan, index) => {
      const p = extendScreenPrompt({
        project,
        screen,
        currentHtml: args.baseHtml,
        request: args.request,
        direction: plan,
        siblings: plans.filter((_, i) => i !== index).map((x) => x.name),
        imageCount: args.images?.length,
      })
      try {
        const text = await forPurpose(runner, 'screen')(withImages(p, args.images), {
          signal,
          onDelta: (t) => args.onProgress?.({ index, partial: parseSections(t)[0] ?? null }),
        })
        const parsed = parseSections(text)[0] ?? parseLooseHtml(text)
        if (!parsed?.html) throw new Error('Model returned no <sections> block')
        return await enforceTokens(
          runner,
          project,
          'element',
          parsed,
          args.repair !== false,
          signal,
        )
      } catch (e) {
        return toError(e)
      }
    }),
  ).then(throwIfAborted(signal))
}

/**
 * Words that mean "add to this page" rather than "rethink this page". Used to
 * correct a model that routed an add-sections request to screen-variants,
 * which redesigns the whole page and so brings back the hero.
 */
const EXTEND_WORDS =
  /\b(add|adding|extend|continue|build out|flesh out|below|underneath|beneath|after the|under the|next section|more sections|rest of the (page|site)|the sections|new sections?|another section)\b/i
const RETHINK_WORDS =
  /\b(redesign|rethink|start over|from scratch|whole (page|screen)|different (layout|take))\b/i

/** Turn screen-variants into extend-screen when the request is clearly "add sections". */
export function preferExtend(intent: ChatIntent, project: Project): ChatIntent {
  if (intent.kind !== 'screen-variants') return intent
  const screen = project.screens.find((s) => s.id === intent.screenId)
  // A microflow is one interaction: "add" changes it, it never grows sections.
  if (!screen || !currentHtml(screen) || isMicroflow(screen)) return intent
  if (!EXTEND_WORDS.test(intent.request) || RETHINK_WORDS.test(intent.request)) return intent
  return { kind: 'extend-screen', screenId: intent.screenId, request: intent.request }
}

export async function editScreen(args: {
  runner: AIRunner
  project: Project
  html: string
  request: string
  signal?: AbortSignal
  repair?: boolean
  images?: AIImageInput[]
  /** Frame size when the screen is a microflow (its interaction must keep working). */
  microflow?: { width: number; height: number }
  /** The microflow's current prototype script, to update alongside the html. */
  script?: string
}): Promise<ParsedScreen> {
  const text = await forPurpose(args.runner, 'edit')(
    withImages(editScreenPrompt({ ...args, imageCount: args.images?.length }), args.images),
    { signal: args.signal },
  )
  const parsed = args.microflow ? pickMicroflow(text) : pickScreen(text)
  if (!parsed?.html) throw new Error('Model returned no <screen> block')
  return enforceTokens(
    args.runner,
    args.project,
    'screen',
    parsed,
    args.repair !== false,
    args.signal,
  )
}

/**
 * "Try 3 ways" for a microflow: `count` versions of the same content, each
 * built around a different interaction pattern (hover overlay, bottom tabs,
 * carousel, ...; see MICROFLOW_PATTERNS), in parallel. No planner: the
 * patterns are the plan, so the options always differ in how they work.
 */
export async function generateMicroflowWays(args: {
  runner: AIRunner
  project: Project
  screen: Screen
  /** The microflow's current html. */
  html: string
  request: string
  count: number
  /** Override the patterns (defaults to MICROFLOW_PATTERNS from the start). */
  patterns?: MicroflowPattern[]
  signal?: AbortSignal
  onProgress?: (p: VariantProgress) => void
  repair?: boolean
}): Promise<(ParsedScreen | Error)[]> {
  const { runner, project, screen, signal } = args
  const all = args.patterns?.length ? args.patterns : MICROFLOW_PATTERNS
  const patterns = Array.from({ length: args.count }, (_, i) => all[i % all.length]!)
  return Promise.all(
    patterns.map(async (pattern, index) => {
      const p = microflowWayPrompt({
        project,
        screen,
        html: args.html,
        request: args.request,
        pattern,
        index,
        count: args.count,
        siblings: patterns.filter((_, i) => i !== index).map((x) => x.name),
      })
      try {
        const text = await forPurpose(runner, 'microflow')(p, {
          signal,
          onDelta: (t) => args.onProgress?.({ index, partial: partialMicroflow(t) }),
        })
        const parsed = pickMicroflow(text)
        if (!parsed?.html) throw new Error('Model returned no <screen> block')
        const named = { ...parsed, name: parsed.name || pattern.name }
        return await enforceTokens(runner, project, 'screen', named, args.repair !== false, signal)
      } catch (e) {
        return toError(e)
      }
    }),
  ).then(throwIfAborted(signal))
}

export interface ScreenshotOptions {
  runner: AIRunner
  project: Project
  /** Screenshots; the first is the screen to rebuild, any others add context. */
  images: AIImageInput[]
  /** Name for the new screen. */
  name?: string
  /** Extra instructions ("make it dark", "skip the cookie banner"). */
  request?: string
  /**
   * How many versions. 1 gives a faithful rebuild; 2 adds one restyled fully
   * in the design system; 3 adds one with an improved layout.
   */
  count?: number
  signal?: AbortSignal
  onProgress?: (p: VariantProgress) => void
  repair?: boolean
}

const SCREENSHOT_ORDER: ScreenshotMode[] = ['faithful', 'restyled', 'improved']

/**
 * Screenshot → editable screen. Returns one result per version (an Error for
 * a version that failed), each with the device the model judged the
 * screenshot to be, so the caller can size the frame.
 */
export async function screenFromScreenshot(
  args: ScreenshotOptions,
): Promise<(ParsedScreen | Error)[]> {
  if (!args.images.length) throw new Error('Paste or attach a screenshot first')
  const count = Math.min(Math.max(args.count ?? 1, 1), SCREENSHOT_ORDER.length)
  const runner = forPurpose(args.runner, 'screenshot')
  return Promise.all(
    SCREENSHOT_ORDER.slice(0, count).map(async (mode, index) => {
      try {
        const p = screenshotToScreenPrompt({
          project: args.project,
          name: args.name || 'Imported screen',
          mode,
          request: args.request,
          imageCount: args.images.length,
        })
        const text = await runner(
          { ...p, images: args.images },
          {
            signal: args.signal,
            onDelta: (t) => args.onProgress?.({ index, partial: parseScreens(t)[0] ?? null }),
          },
        )
        const parsed = pickScreen(text)
        if (!parsed?.html) throw new Error('Model returned no <screen> block')
        return await enforceTokens(
          args.runner,
          args.project,
          'screen',
          parsed,
          args.repair !== false,
          args.signal,
        )
      } catch (e) {
        return toError(e)
      }
    }),
  ).then(throwIfAborted(args.signal))
}

export async function generateElementVariants(
  args: {
    runner: AIRunner
    project: Project
    screenHtml: string
    elementId: ElementId
    request: string
    count: number
  } & VariantOptions,
): Promise<(ParsedScreen | Error)[]> {
  const { runner, project, signal } = args
  const elementHtml = getElementHtml(args.screenHtml, args.elementId)
  if (!elementHtml) throw new Error(`Element ${args.elementId} not found`)
  const { plans } =
    args.plan === false
      ? { plans: fallbackPlans(args.count) }
      : await planVariants({
          runner,
          project,
          target: 'element',
          subject: `this element of a screen:\n${elementHtml}`,
          request: args.request,
          count: args.count,
          signal,
          images: args.images,
        })
  args.onPlan?.(plans)
  return Promise.all(
    plans.map(async (plan, index) => {
      try {
        const text = await forPurpose(runner, 'element')(
          withImages(
            elementVariantPrompt({
              project,
              screenHtml: args.screenHtml,
              elementHtml,
              request: args.request,
              direction: plan,
              siblings: plans.filter((_, i) => i !== index).map((x) => x.name),
              imageCount: args.images?.length,
            }),
            args.images,
          ),
          {
            signal,
            onDelta: (t) => args.onProgress?.({ index, partial: parseElements(t)[0] ?? null }),
          },
        )
        const parsed = pickElement(text)
        if (!parsed?.html) throw new Error('Model returned no <element> block')
        return await enforceTokens(
          runner,
          project,
          'element',
          parsed,
          args.repair !== false,
          signal,
        )
      } catch (e) {
        return toError(e)
      }
    }),
  ).then(throwIfAborted(signal))
}

export interface ElementEditResult extends EditResult {
  ops: EditOp[]
  /** Design-system problems left in the edited element. */
  violations: string[]
}

/**
 * Small direct edit on a selected element ("bigger", "say Sign up instead").
 * The model returns id-addressed ops; only the selected element's subtree can
 * change, so the rest of the screen is byte-for-byte untouched apart from id
 * normalisation. Throws when the model returned no usable ops.
 */
export async function editElement(args: {
  runner: AIRunner
  project: Project
  screenHtml: string
  elementId: ElementId
  request: string
  signal?: AbortSignal
  images?: AIImageInput[]
}): Promise<ElementEditResult> {
  const elementHtml = getElementHtml(args.screenHtml, args.elementId)
  if (!elementHtml) throw new Error(`Element ${args.elementId} not found`)
  const text = await forPurpose(args.runner, 'element-edit')(
    withImages(
      {
        ...directEditPrompt({
          project: args.project,
          screenHtml: args.screenHtml,
          elementHtml,
          elementId: args.elementId,
          request: args.request,
          imageCount: args.images?.length,
        }),
        effort: 'low' as const,
      },
      args.images,
    ),
    { signal: args.signal },
  )
  const ops = coerceEditOps(parseJson<unknown>(text))
  if (!ops.length) throw new Error('Model returned no edits')
  const result = applyEditOps(args.screenHtml, ops, args.elementId)
  if (!result.applied) throw new Error(`No edits could be applied: ${result.skipped[0]?.reason}`)
  const edited = getElementHtml(result.html, args.elementId) ?? result.html
  return {
    ...result,
    ops,
    violations: findTokenViolations(edited, args.project.designSystem.tokens),
  }
}

export async function generateDesignSystemCandidates(args: {
  runner: AIRunner
  project: Project
  request: string
  section?: TokenSection
  count: number
  signal?: AbortSignal
  plan?: boolean
  images?: AIImageInput[]
}): Promise<(Omit<DesignSystemCandidate, 'id'> | Error)[]> {
  const { plans } =
    args.plan === false
      ? { plans: fallbackPlans(args.count) }
      : await planVariants({
          runner: args.runner,
          project: args.project,
          target: 'design-system',
          subject: args.section ? `the ${args.section} tokens` : 'the whole design system',
          request: args.request,
          count: args.count,
          signal: args.signal,
          images: args.images,
        })
  return Promise.all(
    plans.map(async (plan) => {
      try {
        const text = await forPurpose(args.runner, 'design-system')(
          withImages(
            designSystemPrompt({
              project: args.project,
              request: args.request,
              section: args.section,
              direction: plan,
              imageCount: args.images?.length,
            }),
            args.images,
          ),
          { signal: args.signal },
        )
        const json = parseJson<Omit<DesignSystemCandidate, 'id'>>(text)
        if (!json.tokens || typeof json.tokens !== 'object')
          throw new Error('Model returned no tokens')
        return { ...json, label: json.label || plan.name }
      } catch (e) {
        return toError(e)
      }
    }),
  ).then(throwIfAborted(args.signal))
}

/** One proposed design system for the home picker. */
export interface DesignSystemOption {
  label: string
  rationale?: string
  /** Full, sanitised token set. */
  tokens: DesignTokens
}

/**
 * Proposes `count` distinct whole design systems for a short brief ("calm
 * fintech"), without an open project: the home screen's design-system picker.
 * Same planner + parallel runs as system variants; failed runs are dropped and
 * every result is sanitised. Rejects only when every run failed.
 */
export async function proposeDesignSystems(args: {
  runner: AIRunner
  /** Short description of the feel, may be empty. */
  request: string
  /** An existing brief (product, audience, personality) to design for. */
  brief?: Partial<DesignBrief>
  /** Starting tokens the AI sees as "current" (defaults to the neutral system). */
  base?: DesignTokens
  count?: number
  signal?: AbortSignal
}): Promise<DesignSystemOption[]> {
  const base = args.base ?? DEFAULT_TOKENS
  const now = new Date().toISOString()
  const project: Project = {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: 'prj_picker',
    name: args.brief?.productName || 'New design system',
    onboarded: true,
    designSystem: {
      ...createDesignSystem(args.brief?.productName || 'New system'),
      tokens: structuredClone(base),
      brief: { ...structuredClone(EMPTY_BRIEF), ...args.brief },
    },
    screens: [],
    chat: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    createdAt: now,
    updatedAt: now,
  }
  const request = args.request.trim()
    ? `Propose a complete design system that feels: ${args.request.trim()}. Make each option clearly different from the others in colour, type and shape.`
    : 'Propose a complete, distinctive design system. Make each option clearly different from the others in colour, type and shape.'
  const results = await generateDesignSystemCandidates({
    runner: args.runner,
    project,
    request,
    count: args.count ?? 3,
    signal: args.signal,
  })
  const ok = results.filter((r): r is Exclude<typeof r, Error> => !(r instanceof Error))
  if (!ok.length) {
    const first = results.find((r): r is Error => r instanceof Error)
    throw first ?? new Error('No design systems came back')
  }
  return ok.map((r) => ({
    label: r.label,
    rationale: r.rationale,
    tokens: normalizeTokens(r.tokens, base),
  }))
}

export type InterviewStep =
  | { done: false; questions: InterviewQuestion[] }
  | { done: true; summary: string; brief: Record<string, unknown> }

export async function nextInterviewStep(
  runner: AIRunner,
  args: Parameters<typeof interviewPrompt>[0],
  signal?: AbortSignal,
): Promise<InterviewStep> {
  const text = await forPurpose(runner, 'interview')(
    { ...interviewPrompt(args), effort: 'low' },
    { signal },
  )
  return parseJson<InterviewStep>(text)
}

export type ChatIntent =
  | { kind: 'add-screen'; name: string; request: string }
  | { kind: 'screen-variants'; screenId: ScreenId; request: string }
  /** Add new sections to an existing screen; options differ only in the new sections. */
  | { kind: 'extend-screen'; screenId: ScreenId; request: string }
  | { kind: 'edit-screen'; screenId: ScreenId; request: string }
  | { kind: 'element-variants'; request: string }
  /** Only returned when classifyIntent is called with allowElementEdit. */
  | { kind: 'element-edit'; request: string }
  | { kind: 'design-system'; section: TokenSection | null; request: string }
  | { kind: 'reply'; text: string }

const INTENT_KINDS = new Set([
  'add-screen',
  'screen-variants',
  'extend-screen',
  'edit-screen',
  'element-variants',
  'element-edit',
  'design-system',
  'reply',
])

export async function classifyIntent(
  runner: AIRunner,
  args: Parameters<typeof intentPrompt>[0],
  signal?: AbortSignal,
): Promise<ChatIntent> {
  const text = await forPurpose(runner, 'intent')(
    { ...intentPrompt(args), effort: 'low' },
    { signal },
  )
  let intent: ChatIntent
  try {
    intent = parseJson<ChatIntent>(text)
  } catch {
    // A model that answered in prose instead of json: treat it as a reply.
    return { kind: 'reply', text: text.trim() }
  }
  if (!intent || !INTENT_KINDS.has(intent.kind)) return { kind: 'reply', text: text.trim() }
  if (intent.kind === 'element-edit' && !args.allowElementEdit)
    return { kind: 'element-variants', request: intent.request }
  if (
    (intent.kind === 'screen-variants' ||
      intent.kind === 'extend-screen' ||
      intent.kind === 'edit-screen') &&
    !args.project.screens.some((s) => s.id === intent.screenId)
  ) {
    // Unknown screen id: fall back to the only screen, else ask to add one.
    const only = args.project.screens.length === 1 ? args.project.screens[0]! : null
    if (only) return preferExtend({ ...intent, screenId: only.id }, args.project)
    return { kind: 'add-screen', name: 'New screen', request: intent.request }
  }
  return preferExtend(intent, args.project)
}
