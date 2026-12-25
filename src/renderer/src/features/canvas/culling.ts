import type { FrameRect } from '@shared/types'
import { rectsIntersect } from './geometry'

/**
 * Whether a frame is near enough to the visible area to keep its live iframe.
 * `margin` grows the visible rect on every side as a fraction of its size, so
 * frames mount a little before they scroll into view and don't thrash.
 */
export function isNearViewport(rect: FrameRect, visible: FrameRect, margin = 0.5): boolean {
  const mx = visible.width * margin
  const my = visible.height * margin
  return rectsIntersect(rect, {
    x: visible.x - mx,
    y: visible.y - my,
    width: visible.width + mx * 2,
    height: visible.height + my * 2,
  })
}
