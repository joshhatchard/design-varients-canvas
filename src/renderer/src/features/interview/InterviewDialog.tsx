import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import type { DesignBrief } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Input, Label, Textarea } from '../../components/ui/input'
import { runAI } from '../../state/ai-runner'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { generateDesignSystemVariants } from '../../state/generation'
import { QuestionField } from './QuestionField'
import { list, toDesignBrief } from './briefs'
import {
  advance,
  answerQuestions,
  createSession,
  engineDepth,
  expectedQuestions,
  skipRest,
  type AnswerValue,
  type InterviewSession,
} from './session'

const PROJECT_CONTEXT =
  'A new product. Learn what it is, who it is for, and how it should look and feel, so we can propose a design system (colour, type, radius, density) and design its screens.'

/**
 * The project interview: the long one, run once at the start. It asks a few
 * rounds of questions (AI-written, or from the built-in bank if the AI can't
 * be reached), shows the brief it understood for review, then saves it and
 * asks for design system options.
 */
export function InterviewDialog() {
  const open = useUI((s) => s.interviewOpen)
  const setOpen = useUI((s) => s.setInterviewOpen)
  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="Tell me about your product"
      className="w-[580px]"
    >
      {/* Mounted per open, so every open starts a fresh interview. */}
      {open && <InterviewFlow />}
    </Dialog>
  )
}

function InterviewFlow() {
  const setOpen = useUI((s) => s.setInterviewOpen)
  const [session, setSession] = useState<InterviewSession>(() =>
    createSession({
      kind: 'design-system',
      depth: engineDepth('design-system', useSettings.getState().settings.interviewDepth)!,
      context: PROJECT_CONTEXT,
    }),
  )
  const [history, setHistory] = useState<
    { session: InterviewSession; answers: Record<string, AnswerValue> }[]
  >([])
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({})
  const [busy, setBusy] = useState(true)
  const [review, setReview] = useState<DesignBrief | null>(null)
  const acRef = useRef<AbortController | null>(null)

  const run = useCallback(async (s: InterviewSession) => {
    acRef.current?.abort()
    const ac = new AbortController()
    acRef.current = ac
    setBusy(true)
    try {
      const next = await advance(runAI, s, ac.signal)
      if (ac.signal.aborted) return
      setSession(next)
      if (next.status === 'done') setReview(buildBrief(next))
    } catch {
      // aborted: the dialog closed or the user went back
    } finally {
      if (acRef.current === ac) setBusy(false)
    }
  }, [])

  // First round on mount; abort whatever is running on unmount (dialog closed).
  const first = useRef(session)
  useEffect(() => {
    const ac = new AbortController()
    acRef.current = ac
    void advance(runAI, first.current, ac.signal)
      .then((next) => {
        setSession(next)
        if (next.status === 'done') setReview(buildBrief(next))
      })
      .catch(() => {})
      .finally(() => acRef.current === ac && setBusy(false))
    return () => acRef.current?.abort()
  }, [])

  const close = () => {
    acRef.current?.abort()
    setOpen(false)
  }

  const skipForNow = () => {
    useProject.getState().markOnboarded()
    close()
  }

  const submit = () => {
    if (busy || !session.questions.length) return
    setHistory((h) => [...h, { session, answers }])
    const next = answerQuestions(session, answers)
    setAnswers({})
    setSession(next)
    void run(next)
  }

  const back = () => {
    const prev = history[history.length - 1]
    if (!prev) return
    acRef.current?.abort()
    setBusy(false)
    setHistory((h) => h.slice(0, -1))
    setSession(prev.session)
    setAnswers(prev.answers)
    setReview(null)
  }

  const finishEarly = () => {
    acRef.current?.abort()
    setBusy(false)
    const answered = Object.keys(answers).length ? answerQuestions(session, answers) : session
    const done = skipRest(answered)
    setHistory((h) => [...h, { session, answers }])
    setSession(done)
    setReview(buildBrief(done))
  }

  const create = () => {
    if (!review) return
    const store = useProject.getState()
    store.updateDesignSystem({ brief: review })
    if (review.productName) store.rename(review.productName)
    store.markOnboarded()
    setOpen(false)
    useUI.getState().setRightPanel('design')
    void generateDesignSystemVariants('Propose a design system for this product.')
  }

  const answeredCount = session.transcript.length
  const total = expectedQuestions(session)
  const progress = review ? 1 : Math.min(0.95, answeredCount / Math.max(1, total))

  return (
    <>
      <div className="h-0.5 bg-panel-2">
        <div
          className="h-full bg-brand transition-[width] duration-300"
          style={{ width: `${progress * 100}%` }}
          role="progressbar"
          aria-label="Interview progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        />
      </div>

      {review ? (
        <ReviewStep
          brief={review}
          summary={session.summary}
          onChange={setReview}
          onBack={history.length ? back : undefined}
          onCreate={create}
        />
      ) : (
        <div className="space-y-5 p-5">
          {!session.questions.length && busy && (
            <div className="flex items-center gap-2 text-ui-md text-ink-3">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {answeredCount ? 'Thinking about your answers…' : 'Getting ready…'}
            </div>
          )}
          {session.questions.map((q, i) => (
            <div key={`${session.rounds}-${q.id}`} className="space-y-2">
              <div className="text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">
                {q.question}
              </div>
              <QuestionField
                question={q}
                value={answers[q.id]}
                onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
                onSubmit={submit}
                autoFocus={i === 0}
              />
            </div>
          ))}
          {!!session.questions.length && session.usedFallback && (
            <div className="text-ui text-ink-3">
              The AI isn’t answering right now, so I’m asking the basics myself.
            </div>
          )}
          <div className="flex items-center justify-between pt-1">
            <div className="flex gap-1">
              <Button variant="ghost" onClick={skipForNow}>
                Skip for now
              </Button>
              {history.length > 0 && (
                <Button variant="ghost" onClick={back}>
                  Back
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {answeredCount > 0 && (
                <span className="text-ui text-ink-3">
                  {answeredCount} of about {total}
                </span>
              )}
              {answeredCount >= 2 && (
                <Button variant="outline" onClick={finishEarly}>
                  That’s enough
                </Button>
              )}
              <Button
                variant="primary"
                onClick={submit}
                disabled={busy || !session.questions.length}
              >
                Continue
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function buildBrief(s: InterviewSession): DesignBrief {
  return toDesignBrief(s.brief, s.transcript, useProject.getState().project!.designSystem.brief)
}

function ReviewStep({
  brief,
  summary,
  onChange,
  onBack,
  onCreate,
}: {
  brief: DesignBrief
  summary?: string
  onChange: (b: DesignBrief) => void
  onBack?: () => void
  onCreate: () => void
}) {
  const set = (patch: Partial<DesignBrief>) => onChange({ ...brief, ...patch })
  const listField = (key: 'personality' | 'references' | 'avoid', label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`brief-${key}`}>{label}</Label>
      <Input
        id={`brief-${key}`}
        defaultValue={brief[key].join(', ')}
        onBlur={(e) => set({ [key]: list(e.target.value) })}
      />
    </div>
  )
  return (
    <div className="space-y-4 p-5">
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <div>
          <div className="text-ui-lg font-semibold">Here’s what I understood</div>
          <div className="text-ui-md text-ink-2">
            {summary || 'Fix anything that’s off, then I’ll propose design system options.'}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="brief-name">Product name</Label>
          <Input
            id="brief-name"
            value={brief.productName}
            onChange={(e) => set({ productName: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="brief-audience">Audience</Label>
          <Input
            id="brief-audience"
            value={brief.audience}
            onChange={(e) => set({ audience: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="brief-desc">What it does</Label>
        <Textarea
          id="brief-desc"
          rows={2}
          value={brief.productDescription}
          onChange={(e) => set({ productDescription: e.target.value })}
        />
      </div>
      {listField('personality', 'Feel (comma separated)')}
      {listField('references', 'References')}
      {listField('avoid', 'Avoid')}
      <div className="flex justify-between pt-1">
        {onBack ? (
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button variant="primary" onClick={onCreate}>
          Create design system options
        </Button>
      </div>
    </div>
  )
}
