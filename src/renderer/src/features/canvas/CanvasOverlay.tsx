import type { CanvasViewport, FrameRect } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useCanvas } from './canvas-store'
import { boundsOf, canvasToScreen } from './viewport'

/** Converts a canvas-space rect to screen-space CSS for the overlay layer. */
function toScreen(v: CanvasViewport, r: FrameRect) {
  const p = canvasToScreen(v, r.x, r.y)
  return { left: p.x, top: p.y, width: r.width * v.zoom, height: r.height * v.zoom }
}

/**
 * Screen-space overlay above the frames: marquee, snapping guides and the
 * selection box with its size label. Never takes pointer events.
 */
export function CanvasOverlay({ viewport }: { viewport: CanvasViewport }) {
  const marquee = useCanvas((s) => s.marquee)
  const guides = useCanvas((s) => s.guides)
  const frameDraft = useCanvas((s) => s.frameDraft)
  const selectedIds = useUI((s) => s.selectedScreenIds)
  const screens = useProject((s) => s.project?.screens)
  const selectedFrames = (screens ?? [])
    .filter((x) => selectedIds.includes(x.id))
    .map((x) => x.frame)
  const sel = boundsOf(selectedFrames)

  return (
    <div className="pointer-events-none absolute inset-0" data-testid="canvas-overlay">
      {sel && selectedFrames.length > 1 && (
        <div
          className="absolute border border-select"
          data-testid="selection-bounds"
          style={toScreen(viewport, sel)}
        />
      )}
      {sel && (
        <div
          className="absolute rounded bg-select px-1 text-ui text-brand-ink"
          data-testid="selection-size"
          style={{
            left: canvasToScreen(viewport, sel.x + sel.width / 2, 0).x,
            top: canvasToScreen(viewport, 0, sel.y + sel.height).y + 6,
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
          }}
        >
          {Math.round(sel.width)} × {Math.round(sel.height)}
        </div>
      )}
      {guides.map((g, i) => {
        const a =
          g.axis === 'x'
            ? canvasToScreen(viewport, g.pos, g.from)
            : canvasToScreen(viewport, g.from, g.pos)
        const len = (g.to - g.from) * viewport.zoom
        return (
          <div
            key={i}
            data-testid="snap-guide"
            className="absolute bg-danger"
            style={
              g.axis === 'x'
                ? { left: a.x, top: a.y, width: 1, height: len }
                : { left: a.x, top: a.y, width: len, height: 1 }
            }
          />
        )
      })}
      {frameDraft && (
        <div
          className="absolute border border-select bg-white/60"
          data-testid="frame-draft"
          style={toScreen(viewport, frameDraft)}
        >
          <span className="absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded bg-select px-1 text-ui text-brand-ink tabular-nums">
            {frameDraft.width} × {frameDraft.height}
          </span>
        </div>
      )}
      {marquee && (
        <div
          className="absolute border border-select bg-select/10"
          data-testid="marquee"
          style={toScreen(viewport, marquee)}
        />
      )}
    </div>
  )
}
