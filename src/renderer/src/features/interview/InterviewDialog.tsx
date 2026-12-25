import { useCallback, useEffect, useState } from 'react'
import { nextInterviewStep } from '@shared/ai/engine'
import type { DesignBrief, InterviewQuestion } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { runAI } from '../../state/ai-runner'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { generateDesignSystemVariants } from '../../state/generation'

/**
 * Project onboarding interview → design brief → design system options.
 * TODO(interview workstream): richer question UIs (colour/font pickers, image
 * references), presets path, import-from-URL path, per-page interview before
 * "add a page", progress indicator, skip.
 */
export function InterviewDialog() {
  const open = useUI((s) => s.interviewOpen)
  const setOpen = useUI((s) => s.setInterviewOpen)
  const depth = useSettings((s) => s.settings.interviewDepth)
  const updateDesignSystem = useProject((s) => s.updateDesignSystem)
  const markOnboarded = useProject((s) => s.markOnboarded)
  const rename = useProject((s) => s.rename)
  const [transcript, setTranscript] = useState<{ question: string; answer: string }[]>([])
  const [questions, setQuestions] = useState<InterviewQuestion[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const step = useCallback(
    async (t: { question: string; answer: string }[]) => {
      setBusy(true)
      try {
        const res = await nextInterviewStep(runAI, {
          kind: 'design-system',
          depth: depth === 'off' ? 'quick' : depth,
          context:
            'A new product. Learn what it is, who it is for and how it should look and feel.',
          transcript: t,
        })
        if (res.done) {
          const brief = res.brief as Partial<DesignBrief>
          updateDesignSystem({
            brief: {
              ...useProject.getState().project!.designSystem.brief,
              ...brief,
              answers: Object.fromEntries(t.map((x) => [x.question, x.answer])),
            },
          })
          if (brief.productName) rename(brief.productName)
          markOnboarded()
          setOpen(false)
          void generateDesignSystemVariants('Propose a design system for this product.')
          useUI.getState().setRightPanel('design')
        } else setQuestions(res.questions)
      } finally {
        setBusy(false)
      }
    },
    [depth, markOnboarded, rename, setOpen, updateDesignSystem],
  )

  useEffect(() => {
    if (open && transcript.length === 0 && questions.length === 0) void step([])
  }, [open, step, transcript.length, questions.length])

  const submit = () => {
    const next = [
      ...transcript,
      ...questions.map((q) => ({
        question: q.question,
        answer: answers[q.id] || q.suggestion || '',
      })),
    ]
    setTranscript(next)
    setQuestions([])
    setAnswers({})
    void step(next)
  }

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="Set up your design system"
      className="w-[560px]"
    >
      <div className="space-y-4 p-5">
        {busy && <div className="text-ink-3">Thinking…</div>}
        {questions.map((q) => (
          <div key={q.id} className="space-y-2">
            <div className="text-ui-lg">{q.question}</div>
            {q.options?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((o) => (
                  <Button
                    key={o}
                    size="sm"
                    variant={answers[q.id] === o ? 'primary' : 'secondary'}
                    onClick={() => setAnswers({ ...answers, [q.id]: o })}
                  >
                    {o}
                  </Button>
                ))}
              </div>
            ) : (
              <Input
                value={answers[q.id] ?? ''}
                placeholder={q.suggestion ?? q.placeholder}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
            )}
          </div>
        ))}
        {questions.length > 0 && (
          <div className="flex justify-between">
            <Button
              variant="ghost"
              onClick={() => {
                markOnboarded()
                setOpen(false)
              }}
            >
              Skip for now
            </Button>
            <Button variant="primary" onClick={submit} disabled={busy}>
              Continue
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  )
}
