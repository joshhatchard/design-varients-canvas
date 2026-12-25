import { nextInterviewStep } from '@shared/ai/engine'
import type { AIRunner } from '@shared/ai/runner'
import type { InterviewDepth, InterviewQuestion } from '@shared/types'
import type { QA } from './briefs'
import { PROJECT_QUESTIONS, pageQuestions, type BankQuestion } from './questions'

/**
 * Interview state machine shared by the project interview (dialog) and the
 * per-page interview (chat). Pure apart from the runner, so it is testable
 * with the mock provider.
 *
 * Flow: create → advance (AI asks a round of questions) → answer → advance …
 * until the AI says it has enough, the round limit is hit, or the user skips.
 * If the AI fails, questions come from the built-in bank instead.
 */

export type InterviewKind = 'design-system' | 'page'
export type EngineDepth = 'quick' | 'standard' | 'deep'
export type AnswerValue = string | string[]

export interface InterviewSession {
  kind: InterviewKind
  depth: EngineDepth
  /** What we're designing, for the prompt. */
  context: string
  /** Page name + request (page interviews only), for bank questions and the brief. */
  page?: { name: string; request: string }
  transcript: QA[]
  /** Questions waiting for answers. Empty once done. */
  questions: InterviewQuestion[]
  rounds: number
  status: 'asking' | 'done'
  summary?: string
  /** Raw brief from the model (normalise with briefs.ts). */
  brief?: Record<string, unknown>
  /** True once any round came from the built-in bank. */
  usedFallback: boolean
}

/** Rounds of questions before we stop asking. A round is one AI turn (1–2 questions). */
export const MAX_ROUNDS: Record<InterviewKind, Record<EngineDepth, number>> = {
  'design-system': { quick: 2, standard: 4, deep: 7 },
  page: { quick: 1, standard: 2, deep: 4 },
}

/** The project interview is the long one; page interviews run one step shorter. */
export function engineDepth(kind: InterviewKind, setting: InterviewDepth): EngineDepth | null {
  if (kind === 'design-system') return setting === 'off' ? 'quick' : setting
  if (setting === 'off') return null
  return setting === 'deep' ? 'standard' : 'quick'
}

export function createSession(args: {
  kind: InterviewKind
  depth: EngineDepth
  context: string
  page?: { name: string; request: string }
}): InterviewSession {
  return {
    ...args,
    transcript: [],
    questions: [],
    rounds: 0,
    status: 'asking',
    usedFallback: false,
  }
}

const KINDS = new Set<InterviewQuestion['kind']>(['text', 'single', 'multi', 'color', 'font'])

/** Clean up model questions: valid kinds, string options, unique ids, nothing already asked. */
export function sanitizeQuestions(raw: unknown, asked: QA[]): InterviewQuestion[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set(asked.map((a) => a.question.trim().toLowerCase()))
  const ids = new Set<string>()
  const out: InterviewQuestion[] = []
  raw.forEach((q, i) => {
    if (!q || typeof q !== 'object') return
    const r = q as Record<string, unknown>
    const question = typeof r.question === 'string' ? r.question.trim() : ''
    if (!question || seen.has(question.toLowerCase())) return
    seen.add(question.toLowerCase())
    const options = Array.isArray(r.options)
      ? r.options.filter((o): o is string => typeof o === 'string' && !!o.trim()).slice(0, 8)
      : undefined
    let kind = KINDS.has(r.kind as InterviewQuestion['kind'])
      ? (r.kind as InterviewQuestion['kind'])
      : options?.length
        ? 'single'
        : 'text'
    if ((kind === 'single' || kind === 'multi') && !options?.length) kind = 'text'
    let id = typeof r.id === 'string' && r.id ? r.id : `q${i}`
    while (ids.has(id)) id = `${id}_`
    ids.add(id)
    out.push({
      id,
      question,
      kind,
      options: options?.length ? options : undefined,
      placeholder: typeof r.placeholder === 'string' ? r.placeholder : undefined,
      suggestion: typeof r.suggestion === 'string' && r.suggestion ? r.suggestion : undefined,
    })
  })
  return out.slice(0, 3)
}

function bankFor(s: InterviewSession): BankQuestion<string>[] {
  return s.kind === 'design-system'
    ? PROJECT_QUESTIONS
    : pageQuestions(s.page?.name ?? 'new', s.page?.request)
}

/** Total questions we expect to ask (for the progress bar). */
export function expectedQuestions(s: InterviewSession): number {
  const target = { quick: 3, standard: 6, deep: 10 }[s.depth]
  const cap = s.kind === 'page' ? MAX_ROUNDS.page[s.depth] * 2 : target
  return Math.max(s.transcript.length + s.questions.length, Math.min(target, cap))
}

function stripField(q: BankQuestion<string>): InterviewQuestion {
  const out: InterviewQuestion & { field?: string } = { ...q }
  delete out.field
  return out
}

function nextFromBank(s: InterviewSession): InterviewQuestion[] {
  const asked = new Set(s.transcript.map((t) => t.question))
  const perRound = s.kind === 'page' ? 2 : 1
  const limit = expectedQuestions(s)
  const remaining = Math.max(0, limit - s.transcript.length)
  return bankFor(s)
    .filter((q) => !asked.has(q.question))
    .slice(0, Math.min(perRound, remaining))
    .map(stripField)
}

function done(s: InterviewSession, extra: Partial<InterviewSession> = {}): InterviewSession {
  return { ...s, questions: [], status: 'done', ...extra }
}

const isAbort = (e: unknown) =>
  (e instanceof DOMException && e.name === 'AbortError') ||
  (e instanceof Error && e.name === 'AbortError')

/** Ask the AI for the next round, or finish. Throws only on abort. */
export async function advance(
  runner: AIRunner,
  s: InterviewSession,
  signal?: AbortSignal,
): Promise<InterviewSession> {
  if (s.status === 'done') return s
  if (s.rounds >= MAX_ROUNDS[s.kind][s.depth]) return done(s)
  try {
    const res = await nextInterviewStep(
      runner,
      { kind: s.kind, depth: s.depth, context: s.context, transcript: s.transcript },
      signal,
    )
    if (res.done) {
      const brief =
        res.brief && typeof res.brief === 'object' ? (res.brief as Record<string, unknown>) : {}
      return done(s, { summary: typeof res.summary === 'string' ? res.summary : undefined, brief })
    }
    const questions = sanitizeQuestions(res.questions, s.transcript)
    if (!questions.length) return done(s)
    return { ...s, questions, rounds: s.rounds + 1 }
  } catch (e) {
    if (isAbort(e) || signal?.aborted) throw e
    const questions = nextFromBank(s)
    if (!questions.length) return done(s, { usedFallback: true })
    return { ...s, questions, rounds: s.rounds + 1, usedFallback: true }
  }
}

function answerText(q: InterviewQuestion, v: AnswerValue | undefined): string {
  const given = Array.isArray(v) ? v.filter(Boolean).join(', ') : (v ?? '').trim()
  return given || q.suggestion || ''
}

/** Record answers to the pending questions (blank answers take the suggestion). */
export function answerQuestions(
  s: InterviewSession,
  answers: Record<string, AnswerValue>,
): InterviewSession {
  const qa = s.questions.map((q) => ({
    question: q.question,
    answer: answerText(q, answers[q.id]),
  }))
  return { ...s, transcript: [...s.transcript, ...qa], questions: [] }
}

/** A typed reply that answers the pending questions as a whole. */
export function answerFreeform(s: InterviewSession, text: string): InterviewSession {
  if (!s.questions.length) return s
  const question = s.questions.map((q) => q.question).join(' / ')
  return { ...s, transcript: [...s.transcript, { question, answer: text.trim() }], questions: [] }
}

/** Stop asking and go with what we have. */
export function skipRest(s: InterviewSession): InterviewSession {
  return done(s)
}
