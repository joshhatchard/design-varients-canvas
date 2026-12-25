import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'
import { Tooltip } from './tooltip'

/**
 * App-chrome button (Figma UI3-like, compact). shadcn-style API.
 * Sizes follow the UI spec: sm 24, md 32, lg 36; icon 32, icon-sm 24.
 */
const buttonVariants = cva(
  'inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] text-ui-md font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-brand-ink hover:bg-brand/90',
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

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export function Button({ className, variant, size, asChild, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      // Default to type="button" so buttons inside forms don't submit by accident.
      type={asChild ? undefined : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export interface IconButtonProps extends Omit<ButtonProps, 'size' | 'aria-label'> {
  /** Required: icon buttons have no visible text. Also used as the tooltip. */
  label: string
  size?: 'sm' | 'md'
  /** Shortcut shown in the tooltip, e.g. "mod+," (see formatShortcut). */
  shortcut?: string
  active?: boolean
}

/** Square icon-only button with an accessible name and a tooltip. */
export function IconButton({
  label,
  size = 'md',
  shortcut,
  active,
  variant = 'ghost',
  className,
  ...props
}: IconButtonProps) {
  return (
    <Tooltip content={label} shortcut={shortcut}>
      <Button
        aria-label={label}
        aria-pressed={active}
        variant={variant}
        size={size === 'sm' ? 'icon-sm' : 'icon'}
        className={cn(active && 'bg-panel-hover text-brand hover:text-brand', className)}
        {...props}
      />
    </Tooltip>
  )
}

export { buttonVariants }
