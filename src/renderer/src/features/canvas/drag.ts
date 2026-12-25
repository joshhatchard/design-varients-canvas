import type { FrameRect, Screen, ScreenId } from '@shared/types'
import { boundsOf } from './viewport'
import { snapRect, type Guide } from './snapping'
import { openGroup } from './layout'
import { variantGroupRects } from '../variants/layout'

/** Every rect a screen occupies on the canvas: its frame plus its open variant group. */
export function screenRects(s: Screen): FrameRect[] {
  const g = openGroup(s)
  return [s.frame, ...(g ? variantGroupRects(s, g) : [])]
}

export interface DragStart {
  ids: ScreenId[]
  frames: Record<string, FrameRect>
  /** Rects of screens that are not moving, for snapping. */
  targets: FrameRect[]
}

export function startDrag(screens: Screen[], ids: ScreenId[]): DragStart {
  const frames: Record<string, FrameRect> = {}
  for (const s of screens) if (ids.includes(s.id)) frames[s.id] = { ...s.frame }
  const targets = screens.filter((s) => !ids.includes(s.id)).flatMap(screenRects)
  return { ids, frames, targets }
}

/**
 * New frames for a drag by (dx, dy) canvas units. With `snap`, the moving
 * bounds snap to other screens within `threshold` and guides are returned.
 */
export function dragFrames(
  start: DragStart,
  dx: number,
  dy: number,
  opts: { snap: boolean; threshold: number },
): { frames: Record<string, FrameRect>; guides: Guide[] } {
  const startRects = Object.values(start.frames)
  const bounds = boundsOf(startRects)
  let sx = 0
  let sy = 0
  let guides: Guide[] = []
  if (opts.snap && bounds) {
    const moved = { ...bounds, x: bounds.x + dx, y: bounds.y + dy }
    const r = snapRect(moved, start.targets, opts.threshold)
    sx = r.dx
    sy = r.dy
    guides = r.guides
  }
  const frames: Record<string, FrameRect> = {}
  for (const [id, f] of Object.entries(start.frames))
    frames[id] = { ...f, x: Math.round(f.x + dx + sx), y: Math.round(f.y + dy + sy) }
  return { frames, guides }
}
