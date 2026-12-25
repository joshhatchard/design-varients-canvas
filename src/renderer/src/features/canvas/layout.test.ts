import { describe, expect, it } from 'vitest'
import type { Screen, VariantGroup } from '@shared/types'
import { GROUP_GAP, groupFramePositions, LABEL_ROOM, labelUnit, VARIANT_GAP } from './layout'

const screen = { frame: { x: 10, y: 20, width: 1440, height: 1024 } } as Screen
const group = { variantIds: ['var_a', 'var_b'] } as unknown as VariantGroup

describe('variant row layout', () => {
  it('puts the row under the screen at the device height by default', () => {
    const [a, b] = groupFramePositions(screen, group)
    expect(a).toMatchObject({ x: 10, y: 20 + 1024 + GROUP_GAP, height: 1024 })
    expect(b!.x).toBe(10 + 1440 + VARIANT_GAP)
  })

  it('goes under the whole page and lets each option be as long as its page', () => {
    const [a, b] = groupFramePositions(screen, group, {
      screenHeight: 3000,
      heightOf: (id) => (id === 'var_a' ? 4200 : 500),
    })
    expect(a!.y).toBe(20 + 3000 + GROUP_GAP)
    expect(a!.height).toBe(4200)
    expect(b!.height).toBe(1024)
  })

  it('never moves with zoom; labels shrink instead when zoomed far out', () => {
    expect(labelUnit(1)).toBe(1)
    expect(labelUnit(0.5)).toBe(2)
    // At any zoom the labels' room fits in the gap under the page.
    for (const z of [1, 0.5, 0.3, 0.18, 0.05])
      expect(LABEL_ROOM * labelUnit(z)).toBeLessThanOrEqual(GROUP_GAP)
  })
})
