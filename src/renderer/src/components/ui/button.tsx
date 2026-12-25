import { Slot } from '@radix-ui/react-slot'
import type { VariantProps } from 'class-variance-authority'
import { buttonVariants } from './button-variants'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'
import { Tooltip } from './tooltip'

/**
 * App-chrome button (Figma UI3-like, compact). shadcn-style API.
 * Sizes follow the UI spec: sm 24, md 32, lg 36; icon 32, icon-sm 24.
 */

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
