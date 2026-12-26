import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/utils'

export { Textarea } from './textarea'
export { Label } from './label'

/** shadcn/ui field look (Textarea and the native Select match it). */
const fieldClass =
  'w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-ui-md text-foreground transition-[color,border-color,box-shadow] outline-none placeholder:text-muted-foreground selection:bg-brand selection:text-white hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20 dark:bg-input/30'

export interface InputProps extends Omit<ComponentProps<'input'>, 'size'> {
  /** sm 28px, md 36px (default). */
  inputSize?: 'sm' | 'md'
  /** Icon or text shown inside the field on the left. */
  leading?: ReactNode
}

export function Input({ className, inputSize = 'md', leading, ...props }: InputProps) {
  const input = (
    <input
      data-slot="input"
      className={cn(
        fieldClass,
        inputSize === 'sm' ? 'h-control-sm px-2.5' : 'h-control',
        leading && (inputSize === 'sm' ? 'pl-8' : 'pl-9'),
        className,
      )}
      {...props}
    />
  )
  if (!leading) return input
  return (
    <div className="relative w-full">
      <span
        className={cn(
          'pointer-events-none absolute top-1/2 flex -translate-y-1/2 text-muted-foreground [&_svg]:size-4',
          inputSize === 'sm' ? 'left-2.5' : 'left-3',
        )}
      >
        {leading}
      </span>
      {input}
    </div>
  )
}
