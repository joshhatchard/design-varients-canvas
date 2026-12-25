import { describe, expect, it } from 'vitest'
import { isNearViewport } from './culling'

describe('isNearViewport', () => {
  const view = { x: 0, y: 0, width: 1000, height: 800 }
  it('keeps visible and nearby frames', () => {
    expect(isNearViewport({ x: 10, y: 10, width: 100, height: 100 }, view)).toBe(true)
    expect(isNearViewport({ x: 1300, y: 0, width: 100, height: 100 }, view)).toBe(true)
  })
  it('drops frames beyond the margin', () => {
    expect(isNearViewport({ x: 1600, y: 0, width: 100, height: 100 }, view)).toBe(false)
    expect(isNearViewport({ x: 0, y: -2000, width: 100, height: 100 }, view)).toBe(false)
    expect(isNearViewport({ x: 1300, y: 0, width: 100, height: 100 }, view, 0)).toBe(false)
  })
})
