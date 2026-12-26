import type { VariantProps } from 'class-variance-authority'
import { badgeVariants } from './badge-variants'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {}

/** Small status label (shadcn/ui badge). */
export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />
}

export interface ChipProps extends ComponentProps<'button'> {
  /** "ai" chips are prompt suggestions (violet); "neutral" for filters. */
  tone?: 'ai' | 'neutral'
  selected?: boolean
}

/** Clickable pill (28px): prompt suggestions, filters. */
export function Chip({ className, tone = 'neutral', selected, ...props }: ChipProps) {
  return (
    <button
      type="button"
      data-slot="chip"
      aria-pressed={selected}
      className={cn(
        "inline-flex h-control-sm shrink-0 items-center gap-1.5 rounded-full border px-3 text-ui-md whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0 [&_svg:not([class*='size-']):not([class*='h-'])]:size-3.5",
        tone === 'ai'
          ? 'border-transparent bg-violet-500/12 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300'
          : selected
            ? 'border-transparent bg-primary text-primary-foreground'
            : 'border-border bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
        className,
      )}
      {...props}
    />
  )
}
