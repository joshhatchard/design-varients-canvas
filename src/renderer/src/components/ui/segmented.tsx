import type { KeyboardEvent, ReactNode } from 'react'
import { useRef } from 'react'
import { cn } from '../../lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  /** Accessible name when the label is an icon. */
  ariaLabel?: string
  disabled?: boolean
}

export interface SegmentedControlProps<T extends string> {
  value: T
  options: readonly SegmentedOption<NoInfer<T>>[]
  onValueChange(value: NoInfer<T>): void
  'aria-label': string
  size?: 'sm' | 'md'
  className?: string
}

/** Figma-style segmented control. A radio group: arrow keys move the selection. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onValueChange,
  size = 'md',
  className,
  ...aria
}: SegmentedControlProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const enabled = options.filter((o) => !o.disabled)

  const onKeyDown = (e: KeyboardEvent) => {
    const dir =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0
    if (!dir || enabled.length === 0) return
    e.preventDefault()
    const i = enabled.findIndex((o) => o.value === value)
    const next = enabled[(i + dir + enabled.length) % enabled.length]!
    onValueChange(next.value)
    refs.current[options.indexOf(next)]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={aria['aria-label']}
      onKeyDown={onKeyDown}
      className={cn('inline-flex rounded-[6px] bg-panel-2 p-0.5', className)}
    >
      {options.map((o, i) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            ref={(el) => void (refs.current[i] = el)}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o.ariaLabel}
            disabled={o.disabled}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(o.value)}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1 rounded-[4px] px-2.5 text-ui-md whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-40 [&_svg]:h-3.5 [&_svg]:w-3.5',
              size === 'sm' ? 'h-5' : 'h-7',
              selected ? 'bg-panel-hover text-ink shadow-sm' : 'text-ink-2 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
