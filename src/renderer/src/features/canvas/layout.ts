import type { Screen, VariantGroup, VariantId } from '@shared/types'

/** Where an open variant group's frames sit: a row under the screen. */
export const GROUP_GAP = 120
export const VARIANT_GAP = 80

export function openGroup(screen: Screen): VariantGroup | undefined {
  return [...screen.variantGroups]
    .reverse()
    .find((g) => g.status === 'generating' || g.status === 'open')
}

/**
 * Room the row's labels need above it, in screen px: the group header and each
 * option's name sit above the cards at a fixed on-screen size, so when zoomed
 * out the gap (in canvas units) grows to keep them clear of the page above.
 */
export const LABEL_ROOM = 72

export function rowGap(zoom = 1): number {
  return Math.max(GROUP_GAP, LABEL_ROOM / Math.max(zoom, 0.01))
}

export interface GroupLayoutOptions {
  /** The screen's height on the canvas (pages grow past the viewport). Default: frame height. */
  screenHeight?: number
  /** Each option's height on the canvas. Default: frame height. */
  heightOf?: (variantId: VariantId) => number
  zoom?: number
}

export function groupFramePositions(
  screen: Screen,
  group: VariantGroup,
  opts: GroupLayoutOptions = {},
) {
  const top = screen.frame.y + (opts.screenHeight ?? screen.frame.height) + rowGap(opts.zoom)
  return group.variantIds.map((id, i) => ({
    variantId: id,
    x: screen.frame.x + i * (screen.frame.width + VARIANT_GAP),
    y: top,
    width: screen.frame.width,
    height: Math.max(screen.frame.height, opts.heightOf?.(id) ?? 0),
  }))
}
