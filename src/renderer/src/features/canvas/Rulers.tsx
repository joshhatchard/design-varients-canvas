import type { CanvasViewport, FrameRect } from '@shared/types'
import { rulerTicks } from './ruler-ticks'

const RULER = 20

/**
 * Top and left rulers in canvas coordinates, with the selection's extent
 * highlighted. Pure display; never takes pointer events.
 */
export function Rulers({
  viewport,
  size,
  selection,
}: {
  viewport: CanvasViewport
  size: { width: number; height: number }
  selection: FrameRect | null
}) {
  const top = rulerTicks(viewport.x, viewport.zoom, size.width)
  const left = rulerTicks(viewport.y, viewport.zoom, size.height)
  const z = viewport.zoom
  return (
    <div className="pointer-events-none absolute inset-0" data-testid="rulers">
      <div
        className="absolute left-0 right-0 top-0 overflow-hidden border-b border-line bg-panel"
        style={{ height: RULER }}
      >
        {selection && (
          <div
            className="absolute top-0 h-full bg-select/20"
            style={{ left: (selection.x - viewport.x) * z, width: selection.width * z }}
          />
        )}
        {top.map((t) => (
          <div
            key={`x${t.value}`}
            className="absolute bottom-0 bg-ink-3"
            style={{ left: t.at, width: 1, height: t.major ? 8 : 4 }}
          >
            {t.major && (
              <span className="absolute bottom-2 left-1 text-[9px] leading-none text-ink-3">
                {t.value}
              </span>
            )}
          </div>
        ))}
      </div>
      <div
        className="absolute bottom-0 top-0 overflow-hidden border-r border-line bg-panel"
        // Clear of a floating left panel (Workspace sets --dv-safe-left).
        style={{ width: RULER, left: 'var(--dv-safe-left, 0px)' }}
      >
        {selection && (
          <div
            className="absolute left-0 w-full bg-select/20"
            style={{ top: (selection.y - viewport.y) * z, height: selection.height * z }}
          />
        )}
        {left.map((t) => (
          <div
            key={`y${t.value}`}
            className="absolute right-0 bg-ink-3"
            style={{ top: t.at, height: 1, width: t.major ? 8 : 4 }}
          >
            {t.major && (
              <span
                className="absolute right-2 top-1 origin-top-right text-[9px] leading-none text-ink-3"
                style={{
                  transform: 'rotate(-90deg) translateX(100%)',
                  transformOrigin: 'right top',
                }}
              >
                {t.value}
              </span>
            )}
          </div>
        ))}
      </div>
      <div
        className="absolute top-0 border-b border-r border-line bg-panel"
        style={{ width: RULER, height: RULER, left: 'var(--dv-safe-left, 0px)' }}
      />
    </div>
  )
}
