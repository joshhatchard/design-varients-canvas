import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

export interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange' | 'role'
> {
  checked: boolean
  onCheckedChange(checked: boolean): void
}

/** Toggle switch (role="switch"). Pass aria-label or wrap in a <label>. */
export function Switch({ checked, onCheckedChange, className, disabled, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-40',
        checked ? 'bg-brand' : 'bg-line-strong',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'block h-3 w-3 rounded-full bg-white shadow transition-transform duration-150',
          checked ? 'translate-x-3.5' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}
