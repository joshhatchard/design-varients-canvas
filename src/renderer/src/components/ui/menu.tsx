import type { MouseEvent, ReactNode } from 'react'
import { useRef, useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from './dropdown-menu'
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
  onClick(e: MouseEvent<HTMLElement>): void
  'aria-haspopup': 'menu'
  'aria-expanded': boolean
  'aria-controls'?: string
}

/**
 * Dropdown menu from a list of items (shadcn DropdownMenu underneath).
 * `trigger` receives props to spread on your button; the button must pass
 * unknown props and its ref through to the DOM element (Button and
 * IconButton do). Arrow keys move, Enter or Space picks, Escape closes and
 * returns focus.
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
  const content = useRef<HTMLDivElement>(null)

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        {trigger({
          // Radix opens on pointer down and on Enter/Space/ArrowDown. A click
          // with no pointer behind it (assistive tech, scripted clicks) has
          // detail 0, so open on that too.
          onClick: (e) => {
            if (e.detail === 0) setOpen((o) => !o)
          },
          'aria-haspopup': 'menu',
          'aria-expanded': open,
        })}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        ref={content}
        align={align}
        side={side}
        className={className}
        onCloseAutoFocus={(e) => {
          // An item that opened a dialog or focused a field keeps that focus.
          const active = document.activeElement
          if (active && active !== document.body && !content.current?.contains(active)) {
            e.preventDefault()
          }
        }}
      >
        {items.map((item, i) =>
          item === 'separator' ? (
            <DropdownMenuSeparator key={i} />
          ) : (
            <DropdownMenuItem
              key={i}
              disabled={item.disabled}
              variant={item.danger ? 'destructive' : 'default'}
              onSelect={() => item.onSelect()}
            >
              {item.icon && (
                <span
                  className={item.danger ? 'flex text-destructive' : 'flex text-muted-foreground'}
                >
                  {item.icon}
                </span>
              )}
              <span className="flex-1 truncate">{item.label}</span>
              {item.shortcut && (
                <DropdownMenuShortcut>{formatShortcut(item.shortcut)}</DropdownMenuShortcut>
              )}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
