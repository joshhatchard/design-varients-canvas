import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/utils'

const base =
  'w-full rounded-[6px] border border-transparent bg-panel-2 px-2 text-ui-md text-ink placeholder:text-ink-3 transition-colors hover:border-line-strong focus:border-brand focus:outline-none disabled:opacity-50 aria-[invalid=true]:border-danger'

export interface InputProps extends Omit<ComponentProps<'input'>, 'size'> {
  /** sm 24px, md 32px (default). */
  inputSize?: 'sm' | 'md'
  /** Icon or text shown inside the field on the left. */
  leading?: ReactNode
}

export function Input({ className, inputSize = 'md', leading, ...props }: InputProps) {
  const input = (
    <input
      className={cn(base, inputSize === 'sm' ? 'h-6' : 'h-8', leading && 'pl-7', className)}
      {...props}
    />
  )
  if (!leading) return input
  return (
    <div className="relative w-full">
      <span className="pointer-events-none absolute top-1/2 left-2 flex -translate-y-1/2 text-ink-3 [&_svg]:h-3.5 [&_svg]:w-3.5">
        {leading}
      </span>
      {input}
    </div>
  )
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(base, 'resize-none py-1.5', className)} {...props} />
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-ui text-ink-2', className)} {...props} />
}
