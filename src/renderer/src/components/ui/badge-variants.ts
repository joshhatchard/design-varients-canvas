import { cva } from 'class-variance-authority'

export const badgeVariants = cva(
  'inline-flex h-[18px] items-center gap-1 rounded-[4px] px-1.5 text-ui font-medium whitespace-nowrap [&_svg]:h-3 [&_svg]:w-3',
  {
    variants: {
      tone: {
        neutral: 'bg-panel-2 text-ink-2',
        accent: 'bg-brand/15 text-brand',
        success: 'bg-ok/15 text-ok',
        warning: 'bg-amber-400/15 text-amber-700 dark:text-amber-300',
        danger: 'bg-danger/15 text-danger',
        ai: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)
