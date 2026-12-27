import type { ElementId } from '@shared/types'
import type { ElementBox, ElementRect } from './protocol'

/** Height of the selection label chip in screen pixels (before dividing by zoom). */
const LABEL_PX = 18

/**
 * Hover and selection outlines drawn over a screen iframe, from the boxes the
 * frame reports (viewport coordinates). The design itself is never touched.
 *
 * Lines and labels are divided by the canvas zoom so they stay 1px / 11px on
 * screen at any zoom. Style per the UI spec: selection is a solid accent line
 * with a tag chip above it and a size chip below; hover is a dashed accent line
 * at 60% opacity. While an element is dragged, a thick accent line (or a filled
 * box over an empty container) shows where it will land.
 */
export function ScreenOverlay({
  boxes,
  hoverId,
  selectedId,
  zoom,
  drop = null,
}: {
  boxes: Record<string, ElementBox | null>
  hoverId: ElementId | null
  selectedId: ElementId | null
  zoom: number
  drop?: ElementRect | null
}) {
  const px = 1 / Math.max(zoom, 0.01)
  const hover = hoverId && hoverId !== selectedId ? boxes[hoverId] : null
  const sel = selectedId ? boxes[selectedId] : null
  const label = LABEL_PX * px
  // A drop line has no thickness of its own: 3px on screen, centred on the edge.
  const line = 3 * px
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" data-testid="dv-overlay">
      {hover && (
        <div
          data-testid="dv-hover-box"
          className="absolute border-brand/60"
          style={{
            left: hover.x,
            top: hover.y,
            width: hover.width,
            height: hover.height,
            borderWidth: px,
            borderStyle: 'dashed',
          }}
        />
      )}
      {sel && (
        <div
          data-testid="dv-selection-box"
          className="absolute border-brand"
          style={{
            left: sel.x,
            top: sel.y,
            width: sel.width,
            height: sel.height,
            borderWidth: px,
            borderStyle: 'solid',
          }}
        >
          <span
            className="absolute left-0 rounded-sm bg-brand font-medium whitespace-nowrap text-brand-ink"
            style={{
              // Above the box, or inside its top edge when the box touches the frame top.
              top: sel.y >= label ? -label - px : 0,
              fontSize: 11 * px,
              lineHeight: `${14 * px}px`,
              padding: `${2 * px}px ${4 * px}px`,
              marginLeft: -px,
            }}
          >
            {sel.tag}
          </span>
          <span
            className="absolute left-1/2 -translate-x-1/2 rounded-sm bg-brand whitespace-nowrap text-brand-ink tabular-nums"
            style={{
              top: `calc(100% + ${4 * px}px)`,
              fontSize: 10 * px,
              lineHeight: `${12 * px}px`,
              padding: `${1 * px}px ${4 * px}px`,
            }}
          >
            {Math.round(sel.width)} × {Math.round(sel.height)}
          </span>
        </div>
      )}
      {drop && (
        <div
          data-testid="dv-drop-indicator"
          className={drop.width && drop.height ? 'absolute bg-brand/20' : 'absolute bg-brand'}
          style={{
            left: drop.width ? drop.x : drop.x - line / 2,
            top: drop.height ? drop.y : drop.y - line / 2,
            width: drop.width || line,
            height: drop.height || line,
          }}
        />
      )}
    </div>
  )
}
