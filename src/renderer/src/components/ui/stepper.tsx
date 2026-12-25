import { Minus, Plus } from 'lucide-react'
import { cn } from '../../lib/utils'

/** − value + number stepper (Figma "Stepper"). */
export function Stepper({
  value,
  min,
  max,
  step = 1,
  onValueChange,
  'aria-label': ariaLabel,
  className,
}: {
  value: number
  min: number
  max: number
  step?: number
  onValueChange(value: number): void
  'aria-label': string
  className?: string
}) {
  const set = (v: number) => onValueChange(Math.min(max, Math.max(min, v)))
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex h-8 items-stretch overflow-hidden rounded-[6px] border border-line-strong',
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel}`}
        disabled={value <= min}
        onClick={() => set(value - step)}
        className="flex w-8 items-center justify-center text-ink-2 hover:bg-panel-hover hover:text-ink disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <output
        aria-live="polite"
        className="flex min-w-9 items-center justify-center border-x border-line-strong text-ui-md text-ink tabular-nums"
      >
        {value}
      </output>
      <button
        type="button"
        aria-label={`Increase ${ariaLabel}`}
        disabled={value >= max}
        onClick={() => set(value + step)}
        className="flex w-8 items-center justify-center text-ink-2 hover:bg-panel-hover hover:text-ink disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
