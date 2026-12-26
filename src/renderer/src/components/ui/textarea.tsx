import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

const textareaClass =
  'w-full min-w-0 resize-none rounded-md border border-input bg-transparent px-3 py-2 text-ui-md leading-relaxed text-foreground transition-[color,border-color,box-shadow] outline-none placeholder:text-muted-foreground selection:bg-brand selection:text-white hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive dark:bg-input/30'

/** Multi-line field (shadcn/ui). Fixed height from `rows`; no resize handle. */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(textareaClass, className)} {...props} />
}
