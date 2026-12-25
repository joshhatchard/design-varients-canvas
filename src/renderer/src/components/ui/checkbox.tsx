import { Check } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '../../lib/utils'

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'onChange'> {
  checked: boolean
  onCheckedChange(checked: boolean): void
  label?: ReactNode
  description?: ReactNode
}

/** Native checkbox with custom paint, so forms and keyboard behave normally. */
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
    <div className={cn('flex items-start gap-2', className)}>
      <span className="relative mt-px inline-flex h-3.5 w-3.5 shrink-0">
        <input
          id={inputId}
          type="checkbox"
          checked={checked}
          onChange={(e) => onCheckedChange(e.target.checked)}
          className="peer h-3.5 w-3.5 cursor-pointer appearance-none rounded-[4px] border border-line-strong bg-panel-2 checked:border-brand checked:bg-brand focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand disabled:opacity-40"
          {...props}
        />
        <Check
          aria-hidden
          strokeWidth={3}
          className="pointer-events-none absolute inset-0.5 hidden h-2.5 w-2.5 text-white peer-checked:block"
        />
      </span>
      {(label || description) && (
        <label htmlFor={inputId} className="cursor-pointer">
          {label && <span className="block text-ui-md text-ink">{label}</span>}
          {description && <span className="block text-ui text-ink-3">{description}</span>}
        </label>
      )}
    </div>
  )
}
