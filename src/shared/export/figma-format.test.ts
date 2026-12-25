import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from '../design-system/defaults'
import {
  colorTokenIndex,
  cssColorToFigma,
  fontStyleFor,
  isFigmaExport,
  radiusTokenIndex,
  tokensForFigma,
} from './figma-format'

const close = (a: number, b: number) => Math.abs(a - b) < 0.01

describe('cssColorToFigma', () => {
  it('parses the colours getComputedStyle returns', () => {
    expect(cssColorToFigma('rgb(255, 0, 0)')).toEqual({ r: 1, g: 0, b: 0, a: 1 })
    expect(cssColorToFigma('rgba(0, 0, 0, 0.5)')).toEqual({ r: 0, g: 0, b: 0, a: 0.5 })
    expect(cssColorToFigma('#4f46e5')!.b).toBeCloseTo(229 / 255)
    expect(cssColorToFigma('color(srgb 0.5 0.25 1 / 0.4)')).toEqual({
      r: 0.5,
      g: 0.25,
      b: 1,
      a: 0.4,
    })
  })
  it('converts oklab and oklch', () => {
    const white = cssColorToFigma('oklab(1 0 0)')!
    expect(close(white.r, 1) && close(white.g, 1) && close(white.b, 1)).toBe(true)
    const black = cssColorToFigma('oklch(0 0 0 / 0.1)')!
    expect(black).toMatchObject({ r: 0, g: 0, b: 0, a: 0.1 })
    const red = cssColorToFigma('oklch(0.628 0.2577 29.23)')!
    expect(close(red.r, 1) && red.g < 0.05 && red.b < 0.05).toBe(true)
  })
  it('ignores none and transparent', () => {
    expect(cssColorToFigma('transparent')).toBeNull()
    expect(cssColorToFigma('none')).toBeNull()
  })
})

describe('tokens', () => {
  const t = tokensForFigma(DEFAULT_TOKENS)
  it('flattens tokens to numbers', () => {
    expect(t.radius.md).toBe(10)
    expect(t.radius.full).toBe(9999)
    expect(t.spacing).toBe(4)
    expect(t.fontSizes.base).toBe(16)
    expect(t.fonts.sans).toBe('Inter')
  })
  it('matches computed colours and radii back to tokens', () => {
    const color = colorTokenIndex(t.colors)
    expect(color(cssColorToFigma('rgb(79, 70, 229)')!)).toBe('primary')
    expect(color(cssColorToFigma('rgba(79, 70, 229, 0.5)')!)).toBeUndefined()
    const radius = radiusTokenIndex(t.radius)
    expect(radius(10)).toBe('md')
    expect(radius(3.3e7)).toBe('full')
    expect(radius(7)).toBeUndefined()
  })
})

describe('fontStyleFor', () => {
  it('maps weights to Figma style names', () => {
    expect(fontStyleFor(400, false)).toEqual(['Regular'])
    expect(fontStyleFor(600, false)).toEqual(['SemiBold', 'Semi Bold'])
    expect(fontStyleFor(400, true)[0]).toBe('Italic')
    expect(fontStyleFor(730, true)[0]).toBe('Bold Italic')
  })
})

it('recognises export files', () => {
  expect(isFigmaExport({ format: 'variant-figma', screens: [] })).toBe(true)
  expect(isFigmaExport({ format: 'variant-project' })).toBe(false)
})
