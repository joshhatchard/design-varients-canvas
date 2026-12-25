import type { Screen, VariantGroup, VariantId } from '@shared/types'

/** Where an open variant group's frames sit: a row under the screen. */
export const GROUP_GAP = 160
export const VARIANT_GAP = 80

export function openGroup(screen: Screen): VariantGroup | undefined {
  return [...screen.variantGroups]
    .reverse()
    .find((g) => g.status === 'generating' || g.status === 'open')
}

/**
 * Room the row's labels need above it, in screen px (the group header and each
 * option's name sit above the cards). The layout never moves with zoom, so the
 * pointer stays on the same spot while zooming; below LABEL_MIN_ZOOM the labels
 * shrink with the canvas instead, so they never draw over the page above.
 */
export const LABEL_ROOM = 72
export const LABEL_MIN_ZOOM = LABEL_ROOM / GROUP_GAP

/** Canvas units per screen px for labels in the gap (like 1/zoom, capped). */
export function labelUnit(zoom: number): number {
  return 1 / Math.max(zoom, LABEL_MIN_ZOOM)
}

export interface GroupLayoutOptions {
  /** The screen's height on the canvas (pages grow past the viewport). Default: frame height. */
  screenHeight?: number
  /** Each option's height on the canvas. Default: frame height. */
  heightOf?: (variantId: VariantId) => number
}

export function groupFramePositions(
  screen: Screen,
  group: VariantGroup,
  opts: GroupLayoutOptions = {},
) {
  const top = screen.frame.y + (opts.screenHeight ?? screen.frame.height) + GROUP_GAP
  return group.variantIds.map((id, i) => ({
    variantId: id,
    x: screen.frame.x + i * (screen.frame.width + VARIANT_GAP),
    y: top,
    width: screen.frame.width,
    height: Math.max(screen.frame.height, opts.heightOf?.(id) ?? 0),
  }))
}
