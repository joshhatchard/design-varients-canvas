import { useRef } from 'react'
import type { CanvasViewport, FrameRect, Screen } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useCanvas } from './canvas-store'
import { canvasToScreen } from './viewport'
import { screenRects } from './drag'
import { HANDLES, handleCursor, resizeFrame, type Handle } from './resize'
import { deviceForSize } from '../screens/device'
import { SNAP_PX } from './useScreenDrag'

// White squares with a 1px accent border, in a larger invisible hit area so
// they're easy to grab.
const SIZE = 8
const HIT = 18

function handlePos(h: Handle, r: { left: number; top: number; width: number; height: number }) {
  const x = h.includes('w') ? r.left : h.includes('e') ? r.left + r.width : r.left + r.width / 2
  const y = h.includes('n') ? r.top : h.includes('s') ? r.top + r.height : r.top + r.height / 2
  return { left: x - HIT / 2, top: y - HIT / 2 }
}

/**
 * Figma-style resize handles on the one selected screen, in screen space.
 * Shift keeps the aspect ratio, Alt resizes from the centre, Cmd/Ctrl skips
 * snapping. A size that matches a device preset takes that device.
 */
export function ResizeHandles({ viewport, screen }: { viewport: CanvasViewport; screen: Screen }) {
  const drag = useRef<{
    handle: Handle
    x: number
    y: number
    start: FrameRect
    targets: FrameRect[]
  } | null>(null)
  const p = canvasToScreen(viewport, screen.frame.x, screen.frame.y)
  const r = {
    left: p.x,
    top: p.y,
    width: screen.frame.width * viewport.zoom,
    height: screen.frame.height * viewport.zoom,
  }

  return (
    <>
      {HANDLES.map((h) => (
        <div
          key={h}
          data-testid={`resize-${h}`}
          className="absolute flex items-center justify-center"
          style={{ ...handlePos(h, r), width: HIT, height: HIT, cursor: handleCursor(h) }}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.stopPropagation()
            const screens = useProject.getState().project?.screens ?? []
            drag.current = {
              handle: h,
              x: e.clientX,
              y: e.clientY,
              start: { ...screen.frame },
              targets: screens.filter((s) => s.id !== screen.id).flatMap(screenRects),
            }
            e.currentTarget.setPointerCapture?.(e.pointerId)
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d) return
            const zoom = useProject.getState().project?.viewport.zoom ?? viewport.zoom
            const snap = !(e.metaKey || e.ctrlKey)
            const { frame, guides } = resizeFrame(
              d.start,
              d.handle,
              (e.clientX - d.x) / zoom,
              (e.clientY - d.y) / zoom,
              {
                keepAspect: e.shiftKey,
                fromCenter: e.altKey,
                targets: snap ? d.targets : [],
                threshold: SNAP_PX / zoom,
              },
            )
            useProject
              .getState()
              .updateScreen(screen.id, { frame, device: deviceForSize(frame.width, frame.height) })
            useCanvas.getState().setGuides(guides)
          }}
          onPointerUp={() => {
            drag.current = null
            useCanvas.getState().setGuides([])
          }}
          onPointerCancel={() => {
            drag.current = null
            useCanvas.getState().setGuides([])
          }}
        >
          <span
            className="pointer-events-none block rounded-[1px] border border-select bg-white"
            style={{ width: SIZE, height: SIZE }}
          />
        </div>
      ))}
    </>
  )
}

/** Handles for the single selected screen, if there is exactly one. */
export function SelectionHandles({ viewport }: { viewport: CanvasViewport }) {
  const ids = useUI((s) => s.selectedScreenIds)
  const only = ids.length === 1 ? ids[0] : undefined
  const screen = useProject((s) =>
    only ? s.project?.screens.find((x) => x.id === only) : undefined,
  )
  if (!screen) return null
  return <ResizeHandles viewport={viewport} screen={screen} />
}
