import type { VariantProps } from 'class-variance-authority'
import { badgeVariants } from './badge-variants'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}

export interface ChipProps extends ComponentProps<'button'> {
  /** "ai" chips are prompt suggestions (violet); "neutral" for filters. */
  tone?: 'ai' | 'neutral'
  selected?: boolean
}

/** Clickable pill: prompt suggestions, filters. */
export function Chip({ className, tone = 'neutral', selected, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-ui-md transition-colors focus-visible:outline-2 focus-visible:outline-brand [&_svg]:h-3 [&_svg]:w-3',
        tone === 'ai'
          ? 'bg-violet-500/12 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300'
          : selected
            ? 'bg-brand/15 text-brand'
            : 'bg-panel-2 text-ink-2 hover:bg-panel-hover hover:text-ink',
        className,
      )}
      {...props}
    />
  )
}
