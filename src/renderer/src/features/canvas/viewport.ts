import type { CanvasViewport, FrameRect } from '@shared/types'

/**
 * Pure viewport math. Canvas space → screen space: (p - viewport.xy) * zoom.
 * The canvas DOM layer is transformed with `scale(zoom) translate(-x, -y)`.
 */
export const MIN_ZOOM = 0.02
export const MAX_ZOOM = 4

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

export function screenToCanvas(v: CanvasViewport, sx: number, sy: number) {
  return { x: v.x + sx / v.zoom, y: v.y + sy / v.zoom }
}

export function canvasToScreen(v: CanvasViewport, cx: number, cy: number) {
  return { x: (cx - v.x) * v.zoom, y: (cy - v.y) * v.zoom }
}

/** Zoom keeping the screen-space point (sx, sy) fixed. */
export function zoomAt(
  v: CanvasViewport,
  nextZoom: number,
  sx: number,
  sy: number,
): CanvasViewport {
  const zoom = clampZoom(nextZoom)
  const anchor = screenToCanvas(v, sx, sy)
  return { zoom, x: anchor.x - sx / zoom, y: anchor.y - sy / zoom }
}

export function panBy(v: CanvasViewport, dxScreen: number, dyScreen: number): CanvasViewport {
  return { ...v, x: v.x - dxScreen / v.zoom, y: v.y - dyScreen / v.zoom }
}

export function boundsOf(rects: FrameRect[]): FrameRect | null {
  if (!rects.length) return null
  const minX = Math.min(...rects.map((r) => r.x))
  const minY = Math.min(...rects.map((r) => r.y))
  const maxX = Math.max(...rects.map((r) => r.x + r.width))
  const maxY = Math.max(...rects.map((r) => r.y + r.height))
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/** Viewport that fits `rect` into a viewport of size (w, h) with padding. */
export function fitRect(
  rect: FrameRect,
  w: number,
  h: number,
  padding = 80,
  maxZoom = 1,
): CanvasViewport {
  const zoom = clampZoom(
    Math.min((w - padding * 2) / rect.width, (h - padding * 2) / rect.height, maxZoom),
  )
  return {
    zoom,
    x: rect.x + rect.width / 2 - w / 2 / zoom,
    y: rect.y + rect.height / 2 - h / 2 / zoom,
  }
}
