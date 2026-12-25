import type { FrameRect } from '@shared/types'

export const MINIMAP_SIZE = { width: 192, height: 128 }

/**
 * Maps canvas space into a minimap box. The mapped area is the union of the
 * content bounds and the visible viewport, centred in the box with padding.
 */
export interface MinimapLayout {
  scale: number
  /** Canvas → minimap pixels. */
  toMini(r: FrameRect): FrameRect
  /** Minimap pixels → canvas point. */
  fromMini(px: number, py: number): { x: number; y: number }
}

export function minimapLayout(
  content: FrameRect | null,
  view: FrameRect,
  size: { width: number; height: number },
  padding = 8,
): MinimapLayout {
  const area = content
    ? {
        x: Math.min(content.x, view.x),
        y: Math.min(content.y, view.y),
        right: Math.max(content.x + content.width, view.x + view.width),
        bottom: Math.max(content.y + content.height, view.y + view.height),
      }
    : { x: view.x, y: view.y, right: view.x + view.width, bottom: view.y + view.height }
  const aw = Math.max(1, area.right - area.x)
  const ah = Math.max(1, area.bottom - area.y)
  const scale = Math.min((size.width - padding * 2) / aw, (size.height - padding * 2) / ah)
  const ox = (size.width - aw * scale) / 2 - area.x * scale
  const oy = (size.height - ah * scale) / 2 - area.y * scale
  return {
    scale,
    toMini: (r) => ({
      x: r.x * scale + ox,
      y: r.y * scale + oy,
      width: r.width * scale,
      height: r.height * scale,
    }),
    fromMini: (px, py) => ({ x: (px - ox) / scale, y: (py - oy) / scale }),
  }
}
