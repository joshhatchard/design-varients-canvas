import { describe, expect, it } from 'vitest'
import { snapRect } from './snapping'

const target = { x: 0, y: 0, width: 100, height: 100 }

describe('snapRect', () => {
  it('snaps left edge to a neighbour right edge within threshold', () => {
    const r = snapRect({ x: 104, y: 300, width: 50, height: 50 }, [target], 6)
    expect(r.dx).toBe(-4)
    expect(r.guides.some((g) => g.axis === 'x' && g.pos === 100)).toBe(true)
  })
  it('snaps centres', () => {
    const r = snapRect({ x: 200, y: 22, width: 50, height: 50 }, [target], 6)
    // moving centre y = 47 → target centre 50
    expect(r.dy).toBe(3)
    const g = r.guides.find((x) => x.axis === 'y' && x.pos === 50)!
    expect(g.from).toBe(0)
    expect(g.to).toBe(250)
  })
  it('does nothing outside the threshold', () => {
    const r = snapRect({ x: 120, y: 300, width: 50, height: 50 }, [target], 6)
    expect(r).toEqual({ dx: 0, dy: 0, guides: [] })
  })
  it('picks the closest line', () => {
    const r = snapRect({ x: 97, y: 300, width: 20, height: 10 }, [target], 6)
    // left 97→100 is 3, centre 107→100 is 7, right 117 is out → snaps left edge
    expect(r.dx).toBe(3)
  })
  it('merges guides on the same line', () => {
    const r = snapRect({ x: 0, y: 300, width: 100, height: 50 }, [target, { ...target, y: 600 }], 6)
    const xs = r.guides.filter((g) => g.axis === 'x' && g.pos === 0)
    expect(xs).toHaveLength(1)
    expect(xs[0]!.from).toBe(0)
    expect(xs[0]!.to).toBe(700)
  })
})
