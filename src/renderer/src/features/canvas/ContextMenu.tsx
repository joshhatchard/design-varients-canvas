import { useEffect, useLayoutEffect, useRef } from 'react'
import { cn } from '../../lib/utils'
import { useCanvas } from './canvas-store'
import { menuItems, runMenuAction } from './context-menu'

/**
 * The canvas right-click menu, fixed to the window so the layers panel can
 * open it too. Closes on outside click, Escape, scroll or after an action.
 */
export function ContextMenu() {
  const menu = useCanvas((s) => s.contextMenu)
  const close = useCanvas((s) => s.closeContextMenu)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menu) return
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('blur', close)
    }
  }, [menu, close])

  // Keep the menu inside the window (adjusts the DOM after layout, no re-render).
  useLayoutEffect(() => {
    const el = ref.current
    if (!menu || !el) return
    el.style.left = `${Math.max(4, Math.min(menu.x, window.innerWidth - el.offsetWidth - 4))}px`
    el.style.top = `${Math.max(4, Math.min(menu.y, window.innerHeight - el.offsetHeight - 4))}px`
  }, [menu])

  if (!menu) return null
  const sections = menuItems(menu.target)
  return (
    <div
      ref={ref}
      role="menu"
      data-testid="context-menu"
      className="fixed z-50 min-w-48 rounded-lg bg-overlay py-1 text-ui-md shadow-pop"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {sections.map((items, i) => (
        <div key={i} className={cn(i > 0 && 'mt-1 border-t border-line pt-1')}>
          {items.map((it) => (
            <button
              key={it.id}
              role="menuitem"
              disabled={it.disabled}
              className={cn(
                'mx-1 flex h-7 w-[calc(100%-8px)] items-center justify-between gap-6 rounded-md px-2 text-left',
                it.disabled
                  ? 'text-ink-3'
                  : it.danger
                    ? 'text-danger hover:bg-panel-hover'
                    : 'text-ink hover:bg-panel-hover',
              )}
              onClick={() => {
                close()
                runMenuAction(it.id, menu.target)
              }}
            >
              <span>{it.label}</span>
              {it.hint && <span className="text-ink-3">{it.hint}</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
