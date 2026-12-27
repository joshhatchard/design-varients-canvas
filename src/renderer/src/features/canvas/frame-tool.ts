import type { FrameRect } from '@shared/types'
import type { Tool } from '../../state/ui-store'
import { rectFromPoints } from './geometry'

/** Tools that draw a box: a frame, a shape or text. */
export type DrawTool = Extract<Tool, 'frame' | 'rect' | 'ellipse' | 'text'>

export const isDrawTool = (tool: Tool): tool is DrawTool =>
  tool === 'frame' || tool === 'rect' || tool === 'ellipse' || tool === 'text'

/** Drags shorter than this (canvas px, either side) count as a click: a preset-sized frame. */
export const MIN_FRAME_DRAG = 8

/**
 * The frame a frame-tool drag draws, in canvas space, rounded to whole pixels.
 * Shift makes it square (the longer side wins, growing away from the start
 * point). Returns null for a drag under `min` on both sides (treat as a click).
 */
export function frameFromDrag(
  start: { x: number; y: number },
  end: { x: number; y: number },
  opts: { square?: boolean; min?: number } = {},
): FrameRect | null {
  let ex = end.x
  let ey = end.y
  if (opts.square) {
    const side = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y))
    ex = start.x + Math.sign(end.x - start.x || 1) * side
    ey = start.y + Math.sign(end.y - start.y || 1) * side
  }
  const r = rectFromPoints(start, { x: ex, y: ey })
  const min = opts.min ?? MIN_FRAME_DRAG
  if (r.width < min && r.height < min) return null
  const x = Math.round(r.x)
  const y = Math.round(r.y)
  return {
    x,
    y,
    width: Math.max(1, Math.round(r.x + r.width) - x),
    height: Math.max(1, Math.round(r.y + r.height) - y),
  }
}

/** "Frame N" with the next free number among the names already used that way. */
export function nextFrameName(names: string[]): string {
  let max = 0
  for (const n of names) {
    const m = /^Frame (\d+)$/.exec(n)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `Frame ${max + 1}`
}

/** "Microflow N" with the next free number. */
export function nextMicroflowName(names: string[]): string {
  let max = 0
  for (const n of names) {
    const m = /^Microflow (\d+)$/.exec(n)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `Microflow ${max + 1}`
}
