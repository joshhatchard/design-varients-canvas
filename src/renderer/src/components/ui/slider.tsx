import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

export interface SliderProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'value' | 'onChange' | 'min' | 'max'
> {
  value: number
  min: number
  max: number
  step?: number
  onValueChange(value: number): void
  /** Show the current value to the right of the track. */
  showValue?: boolean
  format?: (value: number) => string
}

/**
 * Range slider drawn like shadcn's (primary range on a muted track, outlined
 * thumb) on a native range input, so forms, keyboard and tests behave normally.
 */
export function Slider({
  value,
  min,
  max,
  step = 1,
  onValueChange,
  showValue,
  format = String,
  className,
  ...props
}: SliderProps) {
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100
  return (
    <div className={cn('flex items-center gap-4', className)}>
      <input
        data-slot="slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onValueChange(Number(e.target.value))}
        style={{
          background: `linear-gradient(to right, var(--primary) ${pct}%, var(--color-line-strong) ${pct}%)`,
        }}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full outline-none focus-visible:[&::-webkit-slider-thumb]:ring-[3px] focus-visible:[&::-webkit-slider-thumb]:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:bg-background [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:bg-background [&::-webkit-slider-thumb]:shadow-sm"
        {...props}
      />
      {showValue && (
        <span className="w-10 text-right text-ui-md text-foreground tabular-nums">
          {format(value)}
        </span>
      )}
    </div>
  )
}
