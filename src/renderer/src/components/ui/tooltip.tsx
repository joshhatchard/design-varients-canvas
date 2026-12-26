import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { formatShortcut } from './shortcut-format'

/* shadcn/ui tooltip primitives (Radix). Each Tooltip brings its own provider. */

export function TooltipProvider({
  delayDuration = 400,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider delayDuration={delayDuration} {...props} />
}

export const TooltipRoot = TooltipPrimitive.Root
export const TooltipTrigger = TooltipPrimitive.Trigger

export function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          'z-[60] flex w-fit items-center gap-2 rounded-md bg-foreground px-2.5 py-1.5 text-ui-md whitespace-nowrap text-background animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1',
          className,
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

/**
 * Tooltip: shows after a short hover or on keyboard focus. Wraps its child in
 * an inline-flex span (so disabled buttons still get one); the bubble is
 * portalled, so clipped panels don't cut it off.
 */
export function Tooltip({
  content,
  shortcut,
  side = 'bottom',
  delay = 400,
  children,
}: {
  content: ReactNode
  shortcut?: string
  side?: 'top' | 'bottom' | 'left' | 'right'
  delay?: number
  children: ReactNode
}) {
  return (
    <TooltipProvider delayDuration={delay}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>
          <span className="relative inline-flex">{children}</span>
        </TooltipPrimitive.Trigger>
        <TooltipContent side={side}>
          {content}
          {shortcut && <span className="text-background/60">{formatShortcut(shortcut)}</span>}
        </TooltipContent>
      </TooltipPrimitive.Root>
    </TooltipProvider>
  )
}
