import { Minus, Plus } from 'lucide-react'
import { cn } from '../../lib/utils'

const stepButton =
  'flex w-9 items-center justify-center text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50'

/** − value + number stepper (36px, shadcn field look). */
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
        'inline-flex h-control items-stretch overflow-hidden rounded-md border border-input dark:bg-input/30',
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel}`}
        disabled={value <= min}
        onClick={() => set(value - step)}
        className={stepButton}
      >
        <Minus className="size-4" />
      </button>
      <output
        aria-live="polite"
        className="flex min-w-10 items-center justify-center border-x border-input text-ui-md text-foreground tabular-nums"
      >
        {value}
      </output>
      <button
        type="button"
        aria-label={`Increase ${ariaLabel}`}
        disabled={value >= max}
        onClick={() => set(value + step)}
        className={stepButton}
      >
        <Plus className="size-4" />
      </button>
    </div>
  )
}
