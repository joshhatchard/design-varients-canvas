import { describe, expect, it } from 'vitest'
import { minimapLayout } from './minimap-layout'

describe('minimapLayout', () => {
  const size = { width: 200, height: 100 }
  it('fits content and view into the box and round-trips points', () => {
    const l = minimapLayout(
      { x: 0, y: 0, width: 1000, height: 400 },
      { x: 0, y: 0, width: 500, height: 300 },
      size,
      0,
    )
    expect(l.scale).toBeCloseTo(0.2)
    const r = l.toMini({ x: 0, y: 0, width: 1000, height: 400 })
    expect(r.width).toBeCloseTo(200)
    expect(r.y).toBeCloseTo(10)
    const p = l.fromMini(100, 50)
    expect(p.x).toBeCloseTo(500)
    expect(p.y).toBeCloseTo(200)
  })
  it('includes the view when it is outside the content', () => {
    const l = minimapLayout(
      { x: 0, y: 0, width: 100, height: 100 },
      { x: 900, y: 0, width: 100, height: 100 },
      size,
      0,
    )
    const v = l.toMini({ x: 900, y: 0, width: 100, height: 100 })
    expect(v.x + v.width).toBeLessThanOrEqual(200.001)
  })
  it('works with no content', () => {
    const l = minimapLayout(null, { x: 0, y: 0, width: 100, height: 50 }, size, 0)
    expect(l.scale).toBeCloseTo(2)
  })
})
