import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

/** App-chrome button (Figma-like, compact). shadcn-style API. */
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] text-ui-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-brand-ink hover:bg-brand/90',
        secondary: 'bg-panel-2 text-ink hover:bg-panel-hover',
        ghost: 'text-ink-2 hover:bg-panel-hover hover:text-ink',
        outline: 'border border-line-strong text-ink hover:bg-panel-hover',
        danger: 'bg-danger text-white hover:bg-danger/90',
      },
      size: { sm: 'h-6 px-2', md: 'h-7 px-3', lg: 'h-9 px-4 text-ui-lg', icon: 'h-7 w-7' },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />
}

export { buttonVariants }
