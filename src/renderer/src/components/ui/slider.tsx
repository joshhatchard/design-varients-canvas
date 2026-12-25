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

/** Range slider with the accent fill drawn up to the value. */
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
    <div className={cn('flex items-center gap-3', className)}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onValueChange(Number(e.target.value))}
        style={{
          background: `linear-gradient(to right, var(--color-brand) ${pct}%, var(--color-line-strong) ${pct}%)`,
        }}
        className="h-1 w-full cursor-pointer appearance-none rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
        {...props}
      />
      {showValue && (
        <span className="w-8 text-right text-ui-md text-ink tabular-nums">{format(value)}</span>
      )}
    </div>
  )
}
