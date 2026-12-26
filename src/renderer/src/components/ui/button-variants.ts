import { cva } from 'class-variance-authority'

export const buttonVariants = cva(
  'inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-sm text-ui-md font-medium transition-colors duration-[var(--duration-fast)] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-ink hover:bg-primary-hover',
        secondary: 'bg-panel-2 text-ink hover:bg-panel-hover',
        ghost: 'text-ink-2 hover:bg-panel-hover hover:text-ink',
        outline: 'border border-line-strong text-ink hover:bg-panel-hover',
        danger: 'bg-danger text-white hover:bg-danger/90',
        link: 'h-auto px-0 text-brand hover:underline',
      },
      size: {
        sm: 'h-6 px-2',
        md: 'h-8 px-3',
        lg: 'h-9 px-4 text-ui-lg',
        icon: 'h-8 w-8',
        'icon-sm': 'h-6 w-6 [&_svg]:h-3.5 [&_svg]:w-3.5',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)
