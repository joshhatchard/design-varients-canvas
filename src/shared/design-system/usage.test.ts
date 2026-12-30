import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from './defaults'
import { colorsInUse, tokenUsage } from './usage'

describe('colorsInUse', () => {
  it('finds logical border colours', () => {
    const html = '<div class="border-s-mine md:border-e-yours/50"></div>'
    expect(colorsInUse(['mine', 'yours', 'unused'], [html])).toEqual(['mine', 'yours'])
  })
})

describe('tokenUsage', () => {
  it('counts token classes, pages and layers', () => {
    const html = `<main data-dv-id="el_1" class="bg-background text-foreground font-sans">
      <button data-dv-id="el_2" class="rounded-md bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm">Go</button>
      <a data-dv-id="el_3" class="ds-btn rounded-t-lg text-muted-foreground">x</a></main>`
    const u = tokenUsage(DEFAULT_TOKENS, [html, '<div data-dv-id="el_4" class="bg-surface"></div>'])
    expect(u.pages).toBe(2)
    expect(u.layers).toBe(4)
    expect(u.colors.primary).toBe(2)
    expect(u.colors['primary-foreground']).toBe(1)
    expect(u.colors['muted-foreground']).toBe(1)
    expect(u.colors.muted).toBe(0)
    expect(u.radius.md).toBe(1)
    expect(u.radius.lg).toBe(1)
    expect(u.shadows.sm).toBe(1)
    expect(u.fonts.sans).toBe(1)
    expect(u.components['ds-btn']).toBe(1)
  })
})
