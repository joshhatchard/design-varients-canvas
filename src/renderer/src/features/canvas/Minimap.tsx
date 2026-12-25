import { useRef } from 'react'
import type { CanvasViewport, ScreenId } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { cn } from '../../lib/utils'
import { boundsOf, visibleRect } from './viewport'
import { screenRects } from './drag'
import { MINIMAP_SIZE, minimapLayout } from './minimap'

/**
 * Overview of every frame plus the visible area. Click or drag in it to move
 * the view there.
 */
export function Minimap({
  viewport,
  size,
  onViewport,
}: {
  viewport: CanvasViewport
  size: { width: number; height: number }
  onViewport: (v: CanvasViewport) => void
}) {
  const screens = useProject((s) => s.project?.screens) ?? []
  const selected = useUI((s) => s.selectedScreenIds)
  const dragging = useRef(false)
  const view = visibleRect(viewport, size.width, size.height)
  const layout = minimapLayout(boundsOf(screens.flatMap(screenRects)), view, MINIMAP_SIZE)
  const viewMini = layout.toMini(view)

  const centreOn = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const c = layout.fromMini(e.clientX - r.left, e.clientY - r.top)
    onViewport({ ...viewport, x: c.x - view.width / 2, y: c.y - view.height / 2 })
  }

  return (
    <div
      data-testid="minimap"
      className="relative overflow-hidden rounded-lg border border-line bg-panel shadow-lg"
      style={MINIMAP_SIZE}
      onPointerDown={(e) => {
        dragging.current = true
        e.currentTarget.setPointerCapture?.(e.pointerId)
        centreOn(e)
      }}
      onPointerMove={(e) => dragging.current && centreOn(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      {screens.map((s) => {
        const r = layout.toMini(s.frame)
        return (
          <div
            key={s.id}
            className={cn(
              'pointer-events-none absolute rounded-[1px]',
              selected.includes(s.id as ScreenId) ? 'bg-brand' : 'bg-ink-3',
            )}
            style={{
              left: r.x,
              top: r.y,
              width: Math.max(1, r.width),
              height: Math.max(1, r.height),
            }}
          />
        )
      })}
      <div
        className="pointer-events-none absolute border border-brand bg-brand/10"
        style={{
          left: viewMini.x,
          top: viewMini.y,
          width: viewMini.width,
          height: viewMini.height,
        }}
      />
    </div>
  )
}
