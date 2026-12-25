import type { DesignBrief, PageBrief } from '@shared/types'
import { PROJECT_QUESTIONS, pageQuestions, type BankQuestion } from './questions'

/**
 * Turn whatever the model sent back (or nothing) plus the transcript into a
 * well-formed brief. Models return loose JSON, so every field is coerced and
 * the transcript fills anything missing.
 */

export interface QA {
  question: string
  answer: string
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** Accepts an array of strings or a comma/newline separated string. */
export function list(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\n]/) : []
  return raw
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter((x) => x && !/^(none|no|n\/a|-)$/i.test(x))
}

/** Answer to the bank question with this field, if the transcript asked it. */
function bankAnswer<F extends string>(bank: BankQuestion<F>[], transcript: QA[], field: F): string {
  const texts = new Set(bank.filter((q) => q.field === field).map((q) => q.question))
  return transcript.find((t) => texts.has(t.question))?.answer.trim() ?? ''
}

export function toDesignBrief(raw: unknown, transcript: QA[], current: DesignBrief): DesignBrief {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const from = (field: Parameters<typeof bankAnswer>[2]) =>
    bankAnswer(PROJECT_QUESTIONS, transcript, field as never)
  const pick = (key: keyof DesignBrief, fallback: string) =>
    str(r[key]) || fallback || (current[key] as string)
  const pickList = (key: 'personality' | 'references' | 'avoid', fallback: string) => {
    const fromModel = list(r[key])
    if (fromModel.length) return fromModel
    const fromBank = list(fallback)
    return fromBank.length ? fromBank : current[key]
  }
  return {
    productName: pick('productName', from('productName')),
    productDescription: pick('productDescription', from('productDescription')),
    audience: pick('audience', from('audience')),
    personality: pickList('personality', from('personality')),
    references: pickList('references', from('references')),
    avoid: pickList('avoid', from('avoid')),
    answers: {
      ...current.answers,
      ...Object.fromEntries(transcript.map((t) => [t.question, t.answer])),
    },
  }
}

export function toPageBrief(
  raw: unknown,
  transcript: QA[],
  opts: { pageName: string; request: string },
): PageBrief {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const bank = pageQuestions(opts.pageName, opts.request)
  const from = (f: 'purpose' | 'sections' | 'content' | 'notes') => bankAnswer(bank, transcript, f)

  const content: Record<string, string> = {}
  if (r.content && typeof r.content === 'object' && !Array.isArray(r.content)) {
    for (const [k, v] of Object.entries(r.content as Record<string, unknown>)) {
      const s = typeof v === 'string' ? v : Array.isArray(v) ? list(v).join(', ') : ''
      if (s.trim()) content[k] = s.trim()
    }
  } else if (str(r.content)) content.Content = str(r.content)
  const bankContent = from('content')
  if (bankContent && !Object.keys(content).length) content.Content = bankContent

  // With no brief from the model, keep answers to its own questions as notes.
  const bankTexts = new Set(bank.map((q) => q.question))
  const modelGaveBrief = Object.keys(r).length > 0
  const extra = modelGaveBrief
    ? []
    : transcript.filter((t) => !bankTexts.has(t.question) && t.answer.trim())
  const notes = [str(r.notes) || from('notes'), ...extra.map((t) => `${t.question} ${t.answer}`)]
    .filter(Boolean)
    .join('\n')

  const sections = list(r.sections)
  return {
    purpose: str(r.purpose) || from('purpose') || opts.request,
    sections: sections.length ? sections : list(from('sections')),
    content,
    notes: notes || undefined,
  }
}
