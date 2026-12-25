import { useState } from 'react'
import { AlertCircle, Check, Layers3, Loader2, Settings, Sparkles } from 'lucide-react'
import type { ChatMessage } from '@shared/types'
import { Button } from '../../components/ui/button'
import { emit } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { QuestionField } from '../interview/QuestionField'
import type { AnswerValue } from '../interview/session'
import { useChat } from './chat-store'
import { answerPageInterview, focusProducedGroup } from './controller'
import { Markdown } from './markdown'

export function MessageItem({ message: m }: { message: ChatMessage }) {
  const steps = useChat((s) => s.steps[m.id])
  const pendingHere = useChat((s) => s.interview?.messageId === m.id)
  const isUser = m.role === 'user'

  if (isUser)
    return (
      <div className="ml-auto flex max-w-[88%] flex-col items-end gap-1" data-role="user">
        {!!m.attachments?.length && (
          <div className="flex flex-wrap justify-end gap-1">
            {m.attachments.map((a, i) => (
              <img
                key={i}
                src={a.dataUrl}
                alt={a.name ?? `Attachment ${i + 1}`}
                className="h-16 max-w-[120px] rounded-md border border-line object-cover"
              />
            ))}
          </div>
        )}
        {m.content && (
          <div className="whitespace-pre-wrap rounded-xl rounded-br-[4px] bg-panel-2 px-3 py-2 text-ui-lg leading-5 text-ink">
            <Markdown text={m.content} />
          </div>
        )}
      </div>
    )

  const streaming = m.status === 'streaming'
  return (
    <div className="flex max-w-[94%] gap-2" data-role="assistant">
      <div
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-300',
          streaming && 'animate-pulse',
        )}
      >
        <Sparkles className="h-3 w-3" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className={cn('text-ui-lg leading-5 text-ink', m.status === 'error' && 'text-danger')}>
          {m.content ? (
            <Markdown text={m.content} />
          ) : streaming ? (
            <span className="inline-flex gap-1 py-1" aria-label="Thinking">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-3"
                  style={{ animationDelay: `${i * 160}ms` }}
                />
              ))}
            </span>
          ) : null}
        </div>

        {!!steps?.length && (
          <ol className="space-y-1 rounded-lg bg-panel-2/60 px-2.5 py-2" aria-label="Progress">
            {steps.map((s, i) => (
              <li key={i} className="flex items-center gap-1.5 text-ui text-ink-2">
                {s.state === 'done' ? (
                  <Check className="h-3 w-3 text-ok" />
                ) : s.state === 'active' ? (
                  <Loader2 className="h-3 w-3 animate-spin text-violet-600 dark:text-violet-300" />
                ) : s.state === 'error' ? (
                  <AlertCircle className="h-3 w-3 text-danger" />
                ) : (
                  <span className="mx-1 h-1 w-1 rounded-full bg-ink-3" />
                )}
                <span className={cn(s.state === 'pending' && 'text-ink-3')}>{s.label}</span>
              </li>
            ))}
          </ol>
        )}

        {!!m.questions?.length &&
          (pendingHere ? (
            <InterviewCard message={m} />
          ) : (
            <ul className="space-y-0.5 text-ui text-ink-3">
              {m.questions.map((q) => (
                <li key={q.id}>{q.question}</li>
              ))}
            </ul>
          ))}

        {(m.producedGroupId || m.status === 'error') && (
          <div className="flex gap-1">
            {m.producedGroupId && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => focusProducedGroup(m.producedGroupId!)}
              >
                <Layers3 className="h-3 w-3" />
                Show variants
              </Button>
            )}
            {m.status === 'error' && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => emit({ type: 'settings/open', tab: 'ai' })}
              >
                <Settings className="h-3 w-3" />
                AI settings
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** The per-page interview's questions, answerable with chips or fields. */
function InterviewCard({ message }: { message: ChatMessage }) {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({})
  const busy = useChat((s) => !!s.turn)
  const submit = () => void answerPageInterview({ answers })
  return (
    <div
      className="space-y-3 rounded-lg border border-line bg-panel-2/50 p-2.5"
      data-testid="page-interview"
    >
      {message.questions!.map((q, i) => (
        <div key={q.id} className="space-y-1.5">
          <div className="text-ui-md font-medium text-ink">{q.question}</div>
          <QuestionField
            compact
            question={q}
            value={answers[q.id]}
            onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
            onSubmit={submit}
            autoFocus={i === 0}
          />
        </div>
      ))}
      <div className="flex justify-between gap-1">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void answerPageInterview({ skip: true })}
          disabled={busy}
        >
          Skip, design it now
        </Button>
        <Button size="sm" variant="primary" onClick={submit} disabled={busy}>
          Continue
        </Button>
      </div>
    </div>
  )
}
