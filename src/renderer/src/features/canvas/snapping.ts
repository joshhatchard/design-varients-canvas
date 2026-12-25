import type { FrameRect } from '@shared/types'

/**
 * Smart-guide snapping for dragged frames. Edges and centres of the moving
 * bounds snap to edges and centres of the other frames when within
 * `threshold` canvas units. Returns the extra offset to apply and the guide
 * lines to draw (canvas space).
 */
export interface Guide {
  /** 'x' = vertical line at x = pos; 'y' = horizontal line at y = pos. */
  axis: 'x' | 'y'
  pos: number
  from: number
  to: number
}

export interface SnapResult {
  dx: number
  dy: number
  guides: Guide[]
}

const xLines = (r: FrameRect) => [r.x, r.x + r.width / 2, r.x + r.width]
const yLines = (r: FrameRect) => [r.y, r.y + r.height / 2, r.y + r.height]

function bestOffset(moving: number[], targets: number[], threshold: number): number {
  let best = 0
  let bestDist = Infinity
  for (const m of moving)
    for (const t of targets) {
      const d = Math.abs(t - m)
      if (d <= threshold && d < bestDist) {
        bestDist = d
        best = t - m
      }
    }
  return best
}

export function snapRect(moving: FrameRect, targets: FrameRect[], threshold: number): SnapResult {
  if (!targets.length) return { dx: 0, dy: 0, guides: [] }
  const dx = bestOffset(xLines(moving), targets.flatMap(xLines), threshold)
  const dy = bestOffset(yLines(moving), targets.flatMap(yLines), threshold)
  const snapped = { ...moving, x: moving.x + dx, y: moving.y + dy }

  const guides: Guide[] = []
  const eps = 0.5
  const seen = new Set<string>()
  for (const t of targets) {
    for (const m of xLines(snapped))
      for (const tl of xLines(t))
        if (Math.abs(m - tl) < eps) {
          const key = `x:${Math.round(tl)}`
          const from = Math.min(snapped.y, t.y)
          const to = Math.max(snapped.y + snapped.height, t.y + t.height)
          mergeGuide(guides, seen, key, { axis: 'x', pos: tl, from, to })
        }
    for (const m of yLines(snapped))
      for (const tl of yLines(t))
        if (Math.abs(m - tl) < eps) {
          const key = `y:${Math.round(tl)}`
          const from = Math.min(snapped.x, t.x)
          const to = Math.max(snapped.x + snapped.width, t.x + t.width)
          mergeGuide(guides, seen, key, { axis: 'y', pos: tl, from, to })
        }
  }
  return { dx, dy, guides }
}

function mergeGuide(guides: Guide[], seen: Set<string>, key: string, g: Guide) {
  if (!seen.has(key)) {
    seen.add(key)
    guides.push(g)
    return
  }
  const existing = guides.find((x) => x.axis === g.axis && Math.round(x.pos) === Math.round(g.pos))
  if (existing) {
    existing.from = Math.min(existing.from, g.from)
    existing.to = Math.max(existing.to, g.to)
  }
}
