import type { Screen, VariantGroup, VariantId } from '@shared/types'
import { groupFramePositions } from '../canvas/layout'
import { screenDisplayHeight, variantDisplayHeight } from '../screens/frame-heights'

/**
 * Where an open group's options sit on the canvas.
 * - Page variants: a row under the screen (canvas/layout.ts).
 * - Element options: a column to the right of the screen, one cropped preview
 *   of just that element per option, joined to the element by dashed lines
 *   (Figma frame 3.4).
 */
export const ELEMENT_COLUMN_GAP = 240
/** Used until an option reports its element's real height. */
export const DEFAULT_ELEMENT_HEIGHT = 400

export interface OptionRect {
  variantId: VariantId
  x: number
  y: number
  width: number
  height: number
}

/**
 * `chrome` is the canvas-space room each card needs above and below its
 * preview (label and actions), which grows as you zoom out.
 */
export function elementCardPositions(
  screen: Screen,
  group: VariantGroup,
  heights: Partial<Record<VariantId, number>>,
  chrome: number,
): OptionRect[] {
  const x = screen.frame.x + screen.frame.width + ELEMENT_COLUMN_GAP
  let y = screen.frame.y
  return group.variantIds.map((variantId) => {
    const height = heights[variantId] ?? DEFAULT_ELEMENT_HEIGHT
    const rect = { variantId, x, y, width: screen.frame.width, height }
    y += height + chrome
    return rect
  })
}

/** Page options in a row under the screen, each as tall as its page (frame-heights.ts). */
export function pageCardPositions(screen: Screen, group: VariantGroup, zoom = 1): OptionRect[] {
  return groupFramePositions(screen, group, {
    zoom,
    screenHeight: screenDisplayHeight(screen),
    heightOf: (id) => variantDisplayHeight(id, screen.frame.width, screen.frame.height),
  })
}

/** Canvas rects an open group covers, for zoom-to-fit and focus. */
export function variantGroupRects(screen: Screen, group: VariantGroup): OptionRect[] {
  return group.scope.kind === 'element'
    ? elementCardPositions(screen, group, {}, 120)
    : pageCardPositions(screen, group)
}
