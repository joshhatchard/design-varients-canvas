import type { DevicePreset, FrameRect } from '@shared/types'
import { DEVICE_SIZES } from '@shared/types'
import { snapRect, type Guide } from './snapping'

/** The 8 resize handles: n, s, e, w and the corners. */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
export const MIN_FRAME = 120

export interface ResizeOpts {
  /** Shift: keep the start aspect ratio. */
  keepAspect?: boolean
  /** Alt: resize symmetrically around the centre. */
  fromCenter?: boolean
  /** Snap moving edges to these rects within `threshold` canvas units. */
  targets?: FrameRect[]
  threshold?: number
  min?: number
}

const xLines = (r: FrameRect) => [r.x, r.x + r.width / 2, r.x + r.width]
const yLines = (r: FrameRect) => [r.y, r.y + r.height / 2, r.y + r.height]

function snapEdge(value: number, lines: number[], threshold: number): number {
  let best = value
  let dist = threshold + 1e-9
  for (const l of lines) {
    const d = Math.abs(l - value)
    if (d <= dist) {
      dist = d
      best = l
    }
  }
  return best
}

/**
 * Frame after dragging `handle` by (dx, dy) canvas units from `start`.
 * Width and height never go below `min`; the opposite edge stays put (or the
 * centre, with fromCenter). Guides list the edges now aligned with targets.
 */
export function resizeFrame(
  start: FrameRect,
  handle: Handle,
  dx: number,
  dy: number,
  opts: ResizeOpts = {},
): { frame: FrameRect; guides: Guide[] } {
  const min = opts.min ?? MIN_FRAME
  const moveW = handle.includes('w')
  const moveE = handle.includes('e')
  const moveN = handle.includes('n')
  const moveS = handle.includes('s')
  const k = opts.fromCenter ? 2 : 1
  const targets = opts.targets ?? []
  const threshold = opts.threshold ?? 0
  const tx = targets.flatMap(xLines)
  const ty = targets.flatMap(yLines)

  let left = start.x
  let right = start.x + start.width
  let top = start.y
  let bottom = start.y + start.height

  if (moveE) right = snapEdge(right + dx, tx, threshold)
  if (moveW) left = snapEdge(left + dx, tx, threshold)
  if (moveS) bottom = snapEdge(bottom + dy, ty, threshold)
  if (moveN) top = snapEdge(top + dy, ty, threshold)

  let width = moveE ? right - start.x : moveW ? start.x + start.width - left : start.width
  let height = moveS ? bottom - start.y : moveN ? start.y + start.height - top : start.height
  if (opts.fromCenter) {
    if (moveE || moveW) width = start.width + (width - start.width) * k
    if (moveN || moveS) height = start.height + (height - start.height) * k
  }

  if (opts.keepAspect && start.height > 0) {
    const ratio = start.width / start.height
    const horizontal = moveE || moveW
    const vertical = moveN || moveS
    if (horizontal && !vertical) height = width / ratio
    else if (vertical && !horizontal) width = height * ratio
    else if (
      Math.abs(width - start.width) / start.width >=
      Math.abs(height - start.height) / start.height
    )
      height = width / ratio
    else width = height * ratio
  }

  width = Math.max(min, width)
  height = Math.max(min, height)
  if (opts.keepAspect && start.height > 0) {
    const ratio = start.width / start.height
    if (width / height > ratio) height = width / ratio
    else width = height * ratio
  }

  let x: number
  let y: number
  if (opts.fromCenter) {
    x = start.x + start.width / 2 - width / 2
    y = start.y + start.height / 2 - height / 2
  } else {
    x = moveW ? start.x + start.width - width : start.x
    y = moveN ? start.y + start.height - height : start.y
    if (opts.keepAspect && !moveW && !moveE) x = start.x + start.width / 2 - width / 2
    if (opts.keepAspect && !moveN && !moveS) y = start.y + start.height / 2 - height / 2
  }

  const frame = {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  }
  // Guides for edges that ended exactly on a target line.
  const guides = targets.length ? snapRect(frame, targets, 0).guides : []
  return { frame, guides }
}

/** CSS cursor for a handle. */
export function handleCursor(h: Handle): string {
  return h === 'n' || h === 's'
    ? 'ns-resize'
    : h === 'e' || h === 'w'
      ? 'ew-resize'
      : h === 'ne' || h === 'sw'
        ? 'nesw-resize'
        : 'nwse-resize'
}

/** Device preset whose size matches, else 'custom'. */
export function deviceFor(width: number, height: number): DevicePreset | 'custom' {
  const hit = (Object.keys(DEVICE_SIZES) as DevicePreset[]).find(
    (d) => DEVICE_SIZES[d].width === width && DEVICE_SIZES[d].height === height,
  )
  return hit ?? 'custom'
}
