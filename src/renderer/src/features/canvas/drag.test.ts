import { describe, expect, it } from 'vitest'
import type { Screen } from '@shared/types'
import { dragFrames, startDrag } from './drag'

const screen = (id: string, x: number, y = 0): Screen =>
  ({
    id,
    name: id,
    device: 'mobile',
    frame: { x, y, width: 100, height: 200 },
    variants: [],
    variantGroups: [],
    createdAt: '',
    updatedAt: '',
  }) as unknown as Screen

describe('multi-screen drag', () => {
  const screens = [screen('scr_a', 0), screen('scr_b', 200), screen('scr_c', 1000)]

  it('moves every selected screen by the same delta', () => {
    const s = startDrag(screens, ['scr_a', 'scr_b'] as Screen['id'][])
    expect(s.targets).toHaveLength(1)
    const r = dragFrames(s, 50, 30, { snap: false, threshold: 6 })
    expect(r.frames.scr_a).toMatchObject({ x: 50, y: 30 })
    expect(r.frames.scr_b).toMatchObject({ x: 250, y: 30 })
    expect(r.guides).toEqual([])
  })

  it('snaps the selection bounds to other screens', () => {
    const s = startDrag(screens, ['scr_a'] as Screen['id'][])
    // a's right edge at 100 + 798 = 898; c's left at 1000 is too far; b's... b is a target
    const r = dragFrames(s, 103, 2, { snap: true, threshold: 6 })
    // a.left 103 snaps to b.left? no: a.right 203 → b.left 200 (−3); y 2 → 0
    expect(r.frames.scr_a).toMatchObject({ x: 100, y: 0 })
    expect(r.guides.length).toBeGreaterThan(0)
  })

  it('skips snapping when disabled', () => {
    const s = startDrag(screens, ['scr_a'] as Screen['id'][])
    const r = dragFrames(s, 103, 2, { snap: false, threshold: 6 })
    expect(r.frames.scr_a).toMatchObject({ x: 103, y: 2 })
  })
})
