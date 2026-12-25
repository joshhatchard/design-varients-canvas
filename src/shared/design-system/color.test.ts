import { describe, expect, it } from 'vitest'
import {
  bestForeground,
  contrastGrade,
  contrastRatio,
  ensureContrast,
  mix,
  normalizeHex,
  parseColor,
} from './color'

describe('color', () => {
  it('parses hex, rgb and hsl', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 })
    expect(parseColor('#4f46e580')?.a).toBeCloseTo(0.5, 1)
    expect(parseColor('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30, a: 1 })
    expect(parseColor('rgb(10 20 30 / 0.5)')?.a).toBe(0.5)
    expect(normalizeHex('hsl(0, 100%, 50%)')).toBe('#ff0000')
    expect(parseColor('nope')).toBeNull()
    expect(parseColor('#12')).toBeNull()
  })

  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 0)
    expect(contrastRatio('#777', '#fff')).toBeCloseTo(4.48, 1)
    expect(contrastGrade(4.6)).toBe('AA')
    expect(contrastGrade(2)).toBe('fail')
  })

  it('picks and repairs foregrounds', () => {
    expect(bestForeground('#111827')).toBe('#ffffff')
    expect(bestForeground('#fde047')).toBe('#0a0a0b')
    const fixed = ensureContrast('#9ca3af', '#ffffff', 4.5)
    expect(contrastRatio(fixed, '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
})
