import { describe, expect, it } from 'vitest'
import type { Screen } from '@shared/types'
import { rectFromPoints, rectsIntersect, screensInRect, toggleId, unionIds } from './geometry'

const screen = (id: string, x: number, y: number): Screen =>
  ({
    id: id as Screen['id'],
    name: id,
    device: 'mobile',
    frame: { x, y, width: 100, height: 200 },
    variants: [],
    variantGroups: [],
    createdAt: '',
    updatedAt: '',
  }) as Screen

describe('geometry', () => {
  it('builds a rect from points in any order', () => {
    expect(rectFromPoints({ x: 50, y: 10 }, { x: 10, y: 40 })).toEqual({
      x: 10,
      y: 10,
      width: 40,
      height: 30,
    })
  })
  it('detects overlap and touching', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 }
    expect(rectsIntersect(a, { x: 5, y: 5, width: 10, height: 10 })).toBe(true)
    expect(rectsIntersect(a, { x: 10, y: 0, width: 5, height: 5 })).toBe(true)
    expect(rectsIntersect(a, { x: 11, y: 0, width: 5, height: 5 })).toBe(false)
  })
  it('finds screens touched by a marquee', () => {
    const screens = [screen('scr_a', 0, 0), screen('scr_b', 300, 0), screen('scr_c', 0, 500)]
    expect(screensInRect(screens, { x: 50, y: 50, width: 300, height: 10 })).toEqual([
      'scr_a',
      'scr_b',
    ])
  })
  it('unions and toggles selections', () => {
    expect(unionIds(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c'])
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b'])
  })
})
