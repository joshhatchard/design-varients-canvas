import { useRef } from 'react'
import { cn } from '../lib/utils'

/** Vertical drag handle for resizing a side panel. `side` is where the panel sits. */
export function ResizeHandle({
  side,
  width,
  onResize,
  min = 200,
  max = 520,
}: {
  side: 'left' | 'right'
  width: number
  onResize: (w: number) => void
  min?: number
  max?: number
}) {
  const start = useRef<{ x: number; w: number } | null>(null)
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      className={cn(
        'group relative z-10 w-0 cursor-col-resize',
        side === 'left' ? '-mr-px' : '-ml-px',
      )}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, w: width }
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!start.current) return
        const dx = e.clientX - start.current.x
        const next = start.current.w + (side === 'left' ? dx : -dx)
        onResize(Math.min(max, Math.max(min, next)))
      }}
      onPointerUp={() => (start.current = null)}
      onDoubleClick={() => onResize(side === 'left' ? 240 : 320)}
    >
      <div className="absolute inset-y-0 -left-1 w-2 group-hover:bg-brand/40" />
    </div>
  )
}
