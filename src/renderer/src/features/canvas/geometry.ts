import type { FrameRect, Screen, ScreenId } from '@shared/types'

/** Rect spanning two points (any order). */
export function rectFromPoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
): FrameRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

/** True when the two rects overlap (touching edges count). */
export function rectsIntersect(a: FrameRect, b: FrameRect): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  )
}

/** Screens whose frame touches `rect` (Figma-style marquee: touching selects). */
export function screensInRect(screens: Screen[], rect: FrameRect): ScreenId[] {
  return screens.filter((s) => rectsIntersect(s.frame, rect)).map((s) => s.id)
}

export function translateRect(r: FrameRect, dx: number, dy: number): FrameRect {
  return { ...r, x: r.x + dx, y: r.y + dy }
}

/** Union of selection: base ids plus new ids, no duplicates, base order kept. */
export function unionIds<T>(base: T[], add: T[]): T[] {
  const out = [...base]
  for (const id of add) if (!out.includes(id)) out.push(id)
  return out
}

/** Toggle one id in a selection list. */
export function toggleId<T>(ids: T[], id: T): T[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}
