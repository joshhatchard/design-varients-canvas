import { contrastGrade, contrastRatio, normalizeHex } from '@shared/design-system/color'
import { useState, type ReactNode } from 'react'
import { cn } from '../../../lib/utils'

/** Small form controls for the design-system editors (app chrome style). */

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between first:mt-0">
      <div className="text-ui font-semibold uppercase tracking-wide text-ink-3">{children}</div>
      {action}
    </div>
  )
}

export function Row({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="flex min-h-8 items-center gap-3 text-ui-md text-ink-2">
      <span className="w-28 shrink-0" title={hint}>
        {label}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
    </label>
  )
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(v),
  label,
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
  label: string
}) {
  return (
    <>
      <input
        type="range"
        aria-label={label}
        className="h-1 flex-1 cursor-pointer accent-brand"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="w-14 text-right font-mono text-ui tabular-nums text-ink">
        {format(value)}
      </span>
    </>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-[5px] bg-panel-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex-1 rounded-[4px] px-2 py-1 text-ui-md',
            o.value === value ? 'bg-panel-hover text-ink' : 'text-ink-3 hover:text-ink-2',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Text input that only commits on blur / Enter (so typing doesn't restyle every screen per key). */
export function CommitInput({
  value,
  onCommit,
  className,
  label,
  mono,
  placeholder,
  list,
}: {
  value: string
  onCommit: (v: string) => void
  className?: string
  label: string
  mono?: boolean
  placeholder?: string
  /** id of a <datalist> with suggestions */
  list?: string
}) {
  const [draft, setDraft] = useState(value)
  const [prev, setPrev] = useState(value)
  if (prev !== value) {
    setPrev(value)
    setDraft(value)
  }
  const commit = () => {
    if (draft !== value) onCommit(draft)
  }
  return (
    <input
      aria-label={label}
      value={draft}
      list={list}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') setDraft(value)
      }}
      className={cn(
        'h-7 min-w-0 rounded-[5px] border border-transparent bg-panel-2 px-2 text-ui-md text-ink hover:border-line-strong focus:border-brand focus:outline-none',
        mono && 'font-mono',
        className,
      )}
    />
  )
}

export function ColorField({
  name,
  value,
  onChange,
}: {
  name: string
  value: string
  onChange: (hex: string) => void
}) {
  const hex = normalizeHex(value) ?? '#000000'
  return (
    <span className="flex items-center gap-2">
      <span className="relative h-6 w-6 shrink-0 overflow-hidden rounded border border-line-strong">
        <span className="absolute inset-0" style={{ background: value }} />
        <input
          type="color"
          aria-label={`${name} colour picker`}
          value={hex}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </span>
      <CommitInput
        label={`${name} hex`}
        mono
        value={value}
        className="w-24"
        onCommit={(v) => {
          const n = normalizeHex(v)
          if (n) onChange(n)
        }}
      />
    </span>
  )
}

export function ContrastBadge({ fg, bg }: { fg: string; bg: string }) {
  const ratio = contrastRatio(fg, bg)
  const grade = contrastGrade(ratio)
  return (
    <span
      title={`Contrast ${ratio.toFixed(2)}:1`}
      className={cn(
        'rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
        grade === 'fail'
          ? 'bg-danger/20 text-danger'
          : grade === 'AA large'
            ? 'bg-yellow-500/15 text-yellow-400'
            : 'bg-ok/15 text-ok',
      )}
    >
      {ratio.toFixed(1)} {grade}
    </span>
  )
}
