import { describe, expect, it } from 'vitest'
import { niceStep, rulerTicks } from './ruler-ticks'

describe('rulers', () => {
  it('rounds steps to 1/2/5 × 10ⁿ', () => {
    expect(niceStep(64)).toBe(100)
    expect(niceStep(130)).toBe(200)
    expect(niceStep(300)).toBe(500)
    expect(niceStep(0.3)).toBe(0.5)
  })
  it('places labelled ticks at least minGap apart', () => {
    const ticks = rulerTicks(-37, 1, 500, 64)
    const majors = ticks.filter((t) => t.major)
    expect(majors.map((t) => t.value)).toEqual([0, 100, 200, 300, 400])
    expect(majors[0]!.at).toBe(37)
    expect(ticks.filter((t) => !t.major).length).toBeGreaterThan(majors.length)
    expect(ticks.every((t) => t.at >= 0 && t.at <= 500)).toBe(true)
  })
  it('scales with zoom', () => {
    const majors = rulerTicks(0, 0.1, 1000, 64).filter((t) => t.major)
    expect(majors[1]!.value - majors[0]!.value).toBe(1000)
    expect(majors[1]!.at - majors[0]!.at).toBe(100)
  })
})
