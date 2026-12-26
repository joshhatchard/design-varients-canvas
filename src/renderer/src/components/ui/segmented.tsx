import * as RadioGroupPrimitive from '@radix-ui/react-radio-group'
import type { ReactNode } from 'react'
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

/**
 * Segmented control in the shadcn tabs-list look (md 36px, sm 28px). A radio
 * group (Radix): arrow keys move the selection.
 */
export function SegmentedControl<T extends string>({
  value,
  options,
  onValueChange,
  size = 'md',
  className,
  ...aria
}: SegmentedControlProps<T>) {
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      aria-label={aria['aria-label']}
      loop
      className={cn(
        'inline-flex items-stretch rounded-md bg-muted p-[3px]',
        size === 'sm' ? 'h-control-sm' : 'h-control',
        className,
      )}
    >
      {options.map((o) => (
        <RadioGroupPrimitive.Item
          key={o.value}
          value={o.value}
          aria-label={o.ariaLabel}
          disabled={o.disabled}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm border border-transparent text-ui-md font-medium whitespace-nowrap text-muted-foreground transition-[color,background-color,box-shadow] outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-sm dark:data-[state=checked]:border-input dark:data-[state=checked]:bg-input/30 [&_svg]:shrink-0 [&_svg:not([class*='size-']):not([class*='h-'])]:size-4",
            size === 'sm' ? 'px-2.5' : 'px-3',
          )}
        >
          {o.label}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  )
}
