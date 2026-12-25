import type { DesignSystemCandidate, TokenSection } from '../types/design-system'
import type { InterviewQuestion } from '../types/chat'
import type { ElementId, ScreenId } from '../types/ids'
import type { Project } from '../types/project'
import type { Screen } from '../types/screen'
import { getElementHtml } from '../html/element-ids'
import { parseElements, parseJson, parseScreens, type ParsedScreen } from './parse'
import {
  VARIANT_DIRECTIONS,
  designSystemPrompt,
  editScreenPrompt,
  elementVariantPrompt,
  intentPrompt,
  interviewPrompt,
  screenVariantPrompt,
} from './prompts'
import type { AIRunner } from './runner'

/**
 * The AI engine: provider-agnostic product logic on top of an AIRunner.
 * Variants run as N parallel single-variant runs so they stream independently
 * and the count is just a setting. Callers (renderer/src/state/generation.ts)
 * turn results into Variants / VariantGroups in the store.
 */

export interface VariantProgress {
  index: number
  partial: ParsedScreen | null
}

export async function generateScreenVariants(args: {
  runner: AIRunner
  project: Project
  screen: Screen
  request: string
  count: number
  signal?: AbortSignal
  onProgress?: (p: VariantProgress) => void
}): Promise<(ParsedScreen | Error)[]> {
  const others = args.project.screens.filter((s) => s.id !== args.screen.id).map((s) => s.name)
  return Promise.all(
    Array.from({ length: args.count }, async (_, index) => {
      const p = screenVariantPrompt({
        project: args.project,
        screen: args.screen,
        request: args.request,
        direction: VARIANT_DIRECTIONS[index % VARIANT_DIRECTIONS.length]!,
        otherScreens: others,
      })
      try {
        const text = await args.runner(p, {
          signal: args.signal,
          onDelta: (t) => args.onProgress?.({ index, partial: parseScreens(t)[0] ?? null }),
        })
        const parsed = parseScreens(text)[0]
        if (!parsed?.html) throw new Error('Model returned no <screen> block')
        return parsed
      } catch (e) {
        return e instanceof Error ? e : new Error(String(e))
      }
    }),
  )
}

export async function editScreen(args: {
  runner: AIRunner
  project: Project
  html: string
  request: string
  signal?: AbortSignal
}): Promise<ParsedScreen> {
  const text = await args.runner(editScreenPrompt(args), { signal: args.signal })
  const parsed = parseScreens(text)[0]
  if (!parsed?.html) throw new Error('Model returned no <screen> block')
  return parsed
}

export async function generateElementVariants(args: {
  runner: AIRunner
  project: Project
  screenHtml: string
  elementId: ElementId
  request: string
  count: number
  signal?: AbortSignal
}): Promise<(ParsedScreen | Error)[]> {
  const elementHtml = getElementHtml(args.screenHtml, args.elementId)
  if (!elementHtml) throw new Error(`Element ${args.elementId} not found`)
  return Promise.all(
    Array.from({ length: args.count }, async (_, index) => {
      try {
        const text = await args.runner(
          elementVariantPrompt({
            project: args.project,
            screenHtml: args.screenHtml,
            elementHtml,
            request: args.request,
            direction: VARIANT_DIRECTIONS[index % VARIANT_DIRECTIONS.length]!,
          }),
          { signal: args.signal },
        )
        const parsed = parseElements(text)[0]
        if (!parsed?.html) throw new Error('Model returned no <element> block')
        return parsed
      } catch (e) {
        return e instanceof Error ? e : new Error(String(e))
      }
    }),
  )
}

export async function generateDesignSystemCandidates(args: {
  runner: AIRunner
  project: Project
  request: string
  section?: TokenSection
  count: number
  signal?: AbortSignal
}): Promise<(Omit<DesignSystemCandidate, 'id'> | Error)[]> {
  return Promise.all(
    Array.from({ length: args.count }, async (_, index) => {
      try {
        const text = await args.runner(
          designSystemPrompt({
            project: args.project,
            request: args.request,
            section: args.section,
            direction: VARIANT_DIRECTIONS[index % VARIANT_DIRECTIONS.length]!,
          }),
          { signal: args.signal },
        )
        const json = parseJson<Omit<DesignSystemCandidate, 'id'>>(text)
        if (!json.tokens) throw new Error('Model returned no tokens')
        return json
      } catch (e) {
        return e instanceof Error ? e : new Error(String(e))
      }
    }),
  )
}

export type InterviewStep =
  | { done: false; questions: InterviewQuestion[] }
  | { done: true; summary: string; brief: Record<string, unknown> }

export async function nextInterviewStep(
  runner: AIRunner,
  args: Parameters<typeof interviewPrompt>[0],
  signal?: AbortSignal,
): Promise<InterviewStep> {
  const text = await runner(interviewPrompt(args), { signal })
  return parseJson<InterviewStep>(text)
}

export type ChatIntent =
  | { kind: 'add-screen'; name: string; request: string }
  | { kind: 'screen-variants'; screenId: ScreenId; request: string }
  | { kind: 'edit-screen'; screenId: ScreenId; request: string }
  | { kind: 'element-variants'; request: string }
  | { kind: 'design-system'; section: TokenSection | null; request: string }
  | { kind: 'reply'; text: string }

export async function classifyIntent(
  runner: AIRunner,
  args: Parameters<typeof intentPrompt>[0],
  signal?: AbortSignal,
): Promise<ChatIntent> {
  const text = await runner(intentPrompt(args), { signal })
  return parseJson<ChatIntent>(text)
}
