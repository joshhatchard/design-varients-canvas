import { useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { ScreenId } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useCanvas } from './canvas-store'
import { dragFrames, startDrag, type DragStart } from './drag'
import { toggleId } from './geometry'

/** Screen-space pixels within which a dragged frame snaps. */
export const SNAP_PX = 6

/**
 * Drag a screen by its label. Dragging a selected screen moves the whole
 * selection; shift-click toggles it in the selection. Hold Cmd/Ctrl to drag
 * without snapping.
 */
export function useScreenDrag(screenId: ScreenId, zoom: number) {
  const drag = useRef<{ x: number; y: number; start: DragStart; moved: boolean } | null>(null)

  return {
    onPointerDown(e: ReactPointerEvent<HTMLElement>) {
      if (e.button !== 0) return
      e.stopPropagation()
      const ui = useUI.getState()
      let ids = ui.selectedScreenIds
      if (e.shiftKey) {
        ids = toggleId(ids, screenId)
        ui.selectScreens(ids)
        if (!ids.includes(screenId)) return
      } else if (!ids.includes(screenId)) {
        ids = [screenId]
        ui.selectScreens(ids)
      }
      const screens = useProject.getState().project?.screens ?? []
      drag.current = { x: e.clientX, y: e.clientY, start: startDrag(screens, ids), moved: false }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e: ReactPointerEvent<HTMLElement>) {
      const d = drag.current
      if (!d) return
      const dxs = e.clientX - d.x
      const dys = e.clientY - d.y
      if (!d.moved && Math.hypot(dxs, dys) < 2) return
      d.moved = true
      const { frames, guides } = dragFrames(d.start, dxs / zoom, dys / zoom, {
        snap: !(e.metaKey || e.ctrlKey),
        threshold: SNAP_PX / zoom,
      })
      // One batch per move; the store merges a drag of the same set into one undo step.
      useProject
        .getState()
        .moveScreens(
          Object.entries(frames).map(([id, f]) => ({ id: id as ScreenId, x: f.x, y: f.y })),
        )
      useCanvas.getState().setGuides(guides)
    },
    onPointerUp() {
      drag.current = null
      useCanvas.getState().setGuides([])
    },
  }
}
