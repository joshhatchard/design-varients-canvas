import type { Screen, VariantGroup } from '@shared/types'

/** Where an open variant group's frames sit: a row under the screen. */
export const GROUP_GAP = 120
export const VARIANT_GAP = 80

export function openGroup(screen: Screen): VariantGroup | undefined {
  return [...screen.variantGroups]
    .reverse()
    .find((g) => g.status === 'generating' || g.status === 'open')
}

export function groupFramePositions(screen: Screen, group: VariantGroup) {
  return group.variantIds.map((id, i) => ({
    variantId: id,
    x: screen.frame.x + i * (screen.frame.width + VARIANT_GAP),
    y: screen.frame.y + screen.frame.height + GROUP_GAP,
    width: screen.frame.width,
    height: screen.frame.height,
  }))
}
