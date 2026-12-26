import { cva } from 'class-variance-authority'

/** shadcn/ui badge with the app's tones. 20px tall, hairline border on neutral. */
export const badgeVariants = cva(
  "inline-flex h-5 shrink-0 items-center gap-1 rounded-sm border px-2 text-ui font-medium whitespace-nowrap [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3",
  {
    variants: {
      tone: {
        neutral: 'border-border bg-secondary text-muted-foreground',
        outline: 'border-border bg-transparent text-foreground',
        primary: 'border-transparent bg-primary text-primary-foreground',
        accent: 'border-transparent bg-brand/15 text-brand',
        success: 'border-transparent bg-ok/15 text-ok',
        warning: 'border-transparent bg-amber-400/15 text-amber-700 dark:text-amber-300',
        danger: 'border-transparent bg-destructive/15 text-destructive',
        ai: 'border-transparent bg-violet-500/15 text-violet-700 dark:text-violet-300',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)
