import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '../../lib/utils'

export interface CheckboxProps extends Omit<
  ComponentProps<typeof CheckboxPrimitive.Root>,
  'checked' | 'onCheckedChange' | 'defaultChecked'
> {
  checked: boolean
  onCheckedChange(checked: boolean): void
  label?: ReactNode
  description?: ReactNode
}

/** Checkbox (shadcn/Radix) with an optional label and description beside it. */
export function Checkbox({
  checked,
  onCheckedChange,
  label,
  description,
  className,
  id,
  ...props
}: CheckboxProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <CheckboxPrimitive.Root
        id={inputId}
        data-slot="checkbox"
        checked={checked}
        onCheckedChange={(c) => onCheckedChange(c === true)}
        className="peer mt-0.5 size-4 shrink-0 rounded-xs border border-input transition-shadow outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground dark:bg-input/30 dark:data-[state=checked]:bg-primary"
        {...props}
      >
        <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
          <Check className="size-3.5" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      {(label || description) && (
        <label htmlFor={inputId} className="flex cursor-pointer flex-col gap-0.5">
          {label && <span className="text-ui-md font-medium text-foreground">{label}</span>}
          {description && (
            <span className="text-ui-md leading-relaxed text-muted-foreground">{description}</span>
          )}
        </label>
      )}
    </div>
  )
}
