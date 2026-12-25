import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from './defaults'
import { googleFontsUrl, mergeSection, tokensToThemeCss, typeScale } from './css'

describe('design system css', () => {
  it('emits a tailwind @theme block with semantic colours', () => {
    const css = tokensToThemeCss(DEFAULT_TOKENS)
    expect(css).toContain('@theme {')
    expect(css).toContain('--color-primary: #4f46e5;')
    expect(css).toContain('--radius-lg: 14px;')
    expect(css).toContain('--font-display:')
  })

  it('builds a type scale around the base size', () => {
    expect(typeScale(16, 1.25).base).toBe('16.00px')
    expect(typeScale(16, 1.25).lg).toBe('20.00px')
  })

  it('builds a google fonts url', () => {
    expect(googleFontsUrl(DEFAULT_TOKENS)).toContain('family=Inter')
  })

  it('merges a single section', () => {
    const other = structuredClone(DEFAULT_TOKENS)
    other.radius.lg = '0px'
    other.colors.primary = '#000000'
    const merged = mergeSection(DEFAULT_TOKENS, other, 'radius')
    expect(merged.radius.lg).toBe('0px')
    expect(merged.colors.primary).toBe('#4f46e5')
  })
})
