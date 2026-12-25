import type { KeyboardEvent, ReactNode } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '../../lib/utils'
import { formatShortcut } from './shortcut-format'

export type MenuItem =
  | {
      label: string
      icon?: ReactNode
      shortcut?: string
      onSelect(): void
      danger?: boolean
      disabled?: boolean
    }
  | 'separator'

export interface MenuTriggerProps {
  onClick(): void
  'aria-haspopup': 'menu'
  'aria-expanded': boolean
  'aria-controls'?: string
}

/**
 * Dropdown menu. `trigger` receives the props to spread on your button.
 * Arrow keys move, Enter or Space picks, Escape closes and returns focus.
 */
export function Menu({
  trigger,
  items,
  align = 'start',
  side = 'bottom',
  className,
}: {
  trigger: (props: MenuTriggerProps) => ReactNode
  items: readonly MenuItem[]
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) root.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus()
  }

  useEffect(() => {
    if (!open) return
    list.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus()
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [open])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close(true)
      return
    }
    if (e.key === 'Tab') {
      close(false)
      return
    }
    const els = Array.from(
      list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [],
    )
    const i = els.indexOf(document.activeElement as HTMLElement)
    let next = -1
    if (e.key === 'ArrowDown') next = (i + 1) % els.length
    else if (e.key === 'ArrowUp') next = (i - 1 + els.length) % els.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = els.length - 1
    if (next >= 0) {
      e.preventDefault()
      els[next]?.focus()
    }
  }

  return (
    <div ref={root} className="relative inline-flex">
      {trigger({
        onClick: () => setOpen((o) => !o),
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? id : undefined,
      })}
      {open && (
        <div
          ref={list}
          id={id}
          role="menu"
          onKeyDown={onKeyDown}
          className={cn(
            'absolute z-50 min-w-44 rounded-xl border border-line-strong bg-panel p-1 shadow-2xl',
            side === 'bottom' ? 'top-full mt-1' : 'bottom-full mb-1',
            align === 'start' ? 'left-0' : 'right-0',
            className,
          )}
        >
          {items.map((item, i) =>
            item === 'separator' ? (
              <div key={i} role="separator" className="my-1 h-px bg-line" />
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  close(true)
                  item.onSelect()
                }}
                className={cn(
                  'flex h-7 w-full items-center gap-2 rounded-[6px] px-2 text-left text-ui-md outline-none disabled:opacity-40 [&_svg]:h-3.5 [&_svg]:w-3.5',
                  item.danger
                    ? 'text-danger hover:bg-danger/15 focus:bg-danger/15'
                    : 'text-ink hover:bg-panel-hover focus:bg-panel-hover',
                )}
              >
                {item.icon && <span className="flex text-ink-2">{item.icon}</span>}
                <span className="flex-1">{item.label}</span>
                {item.shortcut && (
                  <span className="text-ui text-ink-3">{formatShortcut(item.shortcut)}</span>
                )}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}
