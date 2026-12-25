import { Check } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import type { InterviewQuestion } from '@shared/types'
import { Input } from '../../components/ui/input'
import { cn } from '../../lib/utils'
import type { AnswerValue } from './session'

/**
 * One interview question with the right control for its kind. Used by the
 * project interview dialog and by question chips in the chat.
 * - text: input (suggestion shown as placeholder, Tab accepts it)
 * - single / multi: chips plus an "Other" input
 * - color: swatches plus a colour picker and hex field
 * - font: chips rendered in their own typeface
 */
export function QuestionField({
  question: q,
  value,
  onChange,
  onSubmit,
  compact,
  autoFocus,
}: {
  question: InterviewQuestion
  value: AnswerValue | undefined
  onChange: (v: AnswerValue) => void
  onSubmit?: () => void
  compact?: boolean
  autoFocus?: boolean
}) {
  const chip = compact ? 'h-6 px-2 text-ui' : 'h-7 px-2.5 text-ui-md'
  const selected = new Set(Array.isArray(value) ? value : value ? [value] : [])
  const options = q.options ?? []
  const custom = Array.isArray(value)
    ? value.filter((v) => !options.includes(v)).join(', ')
    : value && !options.includes(value)
      ? value
      : ''
  const [other, setOther] = useState(custom)

  const toggle = (o: string) => {
    if (q.kind === 'multi') {
      const next = new Set(selected)
      if (next.has(o)) next.delete(o)
      else next.add(o)
      onChange([...next])
    } else onChange(selected.has(o) ? '' : o)
  }

  const setCustom = (text: string) => {
    setOther(text)
    if (q.kind === 'multi') {
      const chosen = [...selected].filter((v) => options.includes(v))
      onChange(text.trim() ? [...chosen, text.trim()] : chosen)
    } else onChange(text)
  }

  const enter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      onSubmit?.()
    }
    if (e.key === 'Tab' && !e.currentTarget.value && q.suggestion && q.kind === 'text') {
      e.preventDefault()
      onChange(q.suggestion)
    }
  }

  if (q.kind === 'text' || !options.length) {
    if (q.kind === 'color') return <ColorField q={q} value={value} onChange={onChange} />
    return (
      <Input
        aria-label={q.question}
        autoFocus={autoFocus}
        value={typeof value === 'string' ? value : ''}
        placeholder={q.suggestion ? `${q.suggestion}  (Tab to use)` : q.placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={enter}
        className={compact ? 'h-7' : 'h-8'}
      />
    )
  }

  if (q.kind === 'color') return <ColorField q={q} value={value} onChange={onChange} />

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1" role={q.kind === 'multi' ? 'group' : 'radiogroup'}>
        {options.map((o) => {
          const on = selected.has(o)
          return (
            <button
              key={o}
              type="button"
              role={q.kind === 'multi' ? 'checkbox' : 'radio'}
              aria-checked={on}
              onClick={() => toggle(o)}
              style={q.kind === 'font' ? { fontFamily: `'${o}', ui-sans-serif` } : undefined}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border transition-colors',
                chip,
                on
                  ? 'border-brand bg-brand/15 text-ink'
                  : 'border-line-strong text-ink-2 hover:bg-panel-hover hover:text-ink',
                !on && o === q.suggestion && 'border-dashed',
              )}
            >
              {on && <Check className="h-3 w-3" />}
              {o}
            </button>
          )
        })}
      </div>
      <Input
        aria-label={`${q.question} (other)`}
        value={other}
        placeholder={q.kind === 'multi' ? 'Something else…' : 'Or type your own…'}
        onChange={(e) => setCustom(e.target.value)}
        onKeyDown={enter}
        className={compact ? 'h-6 text-ui' : 'h-7'}
      />
    </div>
  )
}

const HEX = /^#[0-9a-f]{6}$/i

function ColorField({
  q,
  value,
  onChange,
}: {
  q: InterviewQuestion
  value: AnswerValue | undefined
  onChange: (v: AnswerValue) => void
}) {
  const v = typeof value === 'string' ? value : ''
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {(q.options ?? [])
        .filter((o) => HEX.test(o))
        .map((o) => (
          <button
            key={o}
            type="button"
            aria-label={o}
            aria-pressed={v.toLowerCase() === o.toLowerCase()}
            onClick={() => onChange(o)}
            className={cn(
              'h-6 w-6 rounded-full border-2',
              v.toLowerCase() === o.toLowerCase() ? 'border-ink' : 'border-transparent',
            )}
            style={{ background: o }}
          />
        ))}
      <input
        type="color"
        aria-label="Pick a colour"
        value={HEX.test(v) ? v : '#0d99ff'}
        onChange={(e) => onChange(e.target.value)}
        className="h-6 w-8 cursor-pointer rounded border border-line-strong bg-transparent"
      />
      <Input
        aria-label={q.question}
        value={v}
        placeholder={q.suggestion ?? '#hex or “no preference”'}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-40 font-mono"
      />
    </div>
  )
}
