import type { ReactNode } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '../../lib/utils'
import { formatShortcut } from './shortcut-format'

/**
 * Lightweight tooltip: shows after a short hover or on keyboard focus.
 * Wraps its child in an inline-flex span; no portal, so keep it off clipped edges
 * or pick `side`.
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
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const id = useId()
  useEffect(() => () => clearTimeout(timer.current), [])

  const show = (now = false) => {
    clearTimeout(timer.current)
    if (now) setOpen(true)
    else timer.current = setTimeout(() => setOpen(true), delay)
  }
  const hide = () => {
    clearTimeout(timer.current)
    setOpen(false)
  }

  return (
    <span
      className="relative inline-flex"
      onPointerEnter={() => show()}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(e) => isFocusVisible(e.target) && show(true)}
      onBlur={hide}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          id={id}
          className={cn(
            'pointer-events-none absolute z-[60] flex items-center gap-2 rounded-[6px] bg-neutral-900 px-2 py-1 text-ui-md whitespace-nowrap text-white shadow-lg',
            side === 'bottom' && 'top-full left-1/2 mt-1.5 -translate-x-1/2',
            side === 'top' && 'bottom-full left-1/2 mb-1.5 -translate-x-1/2',
            side === 'left' && 'top-1/2 right-full mr-1.5 -translate-y-1/2',
            side === 'right' && 'top-1/2 left-full ml-1.5 -translate-y-1/2',
          )}
        >
          {content}
          {shortcut && <span className="text-white/60">{formatShortcut(shortcut)}</span>}
        </span>
      )}
    </span>
  )
}

function isFocusVisible(el: Element): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}
