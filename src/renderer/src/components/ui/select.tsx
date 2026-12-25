import { ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  disabled?: boolean
}

export interface SelectProps<T extends string> extends Omit<
  ComponentProps<'select'>,
  'value' | 'onChange' | 'size'
> {
  value: T
  options: readonly SelectOption<NoInfer<T>>[]
  onValueChange(value: NoInfer<T>): void
  selectSize?: 'sm' | 'md'
}

/** Styled native select: keyboard and screen-reader support come for free. */
export function Select<T extends string>({
  value,
  options,
  onValueChange,
  selectSize = 'md',
  className,
  ...props
}: SelectProps<T>) {
  return (
    <div className={cn('relative inline-flex min-w-32', className)}>
      <select
        value={value}
        onChange={(e) => onValueChange(e.target.value as T)}
        className={cn(
          'w-full appearance-none rounded-[6px] border border-transparent bg-panel-2 pr-7 pl-2 text-ui-md text-ink transition-colors hover:border-line-strong focus:border-brand focus:outline-none disabled:opacity-50',
          selectSize === 'sm' ? 'h-6' : 'h-8',
        )}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
    </div>
  )
}
