import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/utils'
import { runCanvasCommand } from './commands'
import { useCanvas } from './canvas-store'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl+'

interface Item {
  label: string
  hint?: string
  run(): void
}

/** Zoom % button with a menu: zoom in/out, fit, selection, presets, minimap toggle. */
export function ZoomMenu({ zoom }: { zoom: number }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const showMinimap = useCanvas((s) => s.showMinimap)
  const toggleMinimap = useCanvas((s) => s.toggleMinimap)
  const showRulers = useCanvas((s) => s.showRulers)
  const toggleRulers = useCanvas((s) => s.toggleRulers)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  const groups: Item[][] = [
    [
      { label: 'Zoom in', hint: `${MOD}+`, run: () => runCanvasCommand('zoomIn') },
      { label: 'Zoom out', hint: `${MOD}-`, run: () => runCanvasCommand('zoomOut') },
      { label: 'Zoom to fit', hint: '⇧1', run: () => runCanvasCommand('zoomToFit') },
      { label: 'Zoom to selection', hint: '⇧2', run: () => runCanvasCommand('zoomToSelection') },
    ],
    [
      { label: 'Zoom to 50%', run: () => runCanvasCommand('zoomTo', 0.5) },
      { label: 'Zoom to 100%', hint: '⇧0', run: () => runCanvasCommand('zoomTo', 1) },
      { label: 'Zoom to 200%', run: () => runCanvasCommand('zoomTo', 2) },
    ],
    [
      { label: showRulers ? 'Hide rulers' : 'Show rulers', hint: '⇧R', run: toggleRulers },
      { label: showMinimap ? 'Hide minimap' : 'Show minimap', run: toggleMinimap },
    ],
  ]

  return (
    <div ref={ref} className="relative">
      <button
        data-testid="zoom-menu-button"
        className={cn(
          'flex items-center gap-1 rounded-sm bg-panel px-2 py-1 text-ui text-ink-2 shadow-panel hover:text-ink',
          open && 'text-ink',
        )}
        onClick={() => setOpen((o) => !o)}
        title="Zoom"
      >
        {Math.round(zoom * 100)}%
        <ChevronDown className="h-3 w-3" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 mb-1 w-52 rounded-lg bg-overlay py-1 shadow-pop"
        >
          {groups.map((items, gi) => (
            <div key={gi} className={cn(gi > 0 && 'mt-1 border-t border-line pt-1')}>
              {items.map((it) => (
                <button
                  key={it.label}
                  role="menuitem"
                  className="mx-1 flex h-7 w-[calc(100%-8px)] items-center justify-between rounded-md px-2 text-left text-ui-md text-ink hover:bg-panel-hover"
                  onClick={() => {
                    it.run()
                    setOpen(false)
                  }}
                >
                  <span>{it.label}</span>
                  {it.hint && <span className="text-ink-3">{it.hint}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
