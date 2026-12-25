import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

const base =
  'w-full rounded-[5px] border border-transparent bg-panel-2 px-2 text-ui-md text-ink placeholder:text-ink-3 hover:border-line-strong focus:border-brand focus:outline-none'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(base, 'h-7', className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(base, 'resize-none py-1.5', className)} {...props} />
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-ui text-ink-2', className)} {...props} />
}
