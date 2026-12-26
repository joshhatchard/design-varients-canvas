import { Slot } from '@radix-ui/react-slot'
import type { VariantProps } from 'class-variance-authority'
import { buttonVariants } from './button-variants'
import type { ButtonHTMLAttributes, Ref } from 'react'
import { cn } from '../../lib/utils'
import { Tooltip } from './tooltip'

/**
 * Button (shadcn/ui). Variants: primary (default), secondary, ghost, outline,
 * danger (destructive), link. Sizes: sm 28, md 36, lg 40; icon 36, icon-sm 28.
 */

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
  ref?: Ref<HTMLButtonElement>
}

export function Button({ className, variant, size, asChild, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="button"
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
        className={cn(active && 'bg-accent text-primary hover:text-primary', className)}
        {...props}
      />
    </Tooltip>
  )
}
