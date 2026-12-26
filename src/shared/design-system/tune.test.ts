import { describe, expect, it } from 'vitest'
import { contrastRatio } from './color'
import { tokensToThemeCss } from './css'
import { DEFAULT_TOKENS } from './defaults'
import { getPreset } from './presets'
import {
  accentChoices,
  accentOf,
  appearanceOf,
  fontChoices,
  fontPair,
  forAppearance,
  HEADING_FONTS,
  paletteDots,
  radiusStep,
  spacingStep,
  withAccent,
  withFonts,
  withRadius,
  withSpacing,
} from './tune'

const base = () => structuredClone(DEFAULT_TOKENS)

describe('tune: spacing', () => {
  it('maps the three steps to a unit and density, and reads them back', () => {
    const compact = withSpacing(base(), 'compact')
    expect(compact.spacing).toEqual({ unit: 3, density: 'compact' })
    expect(spacingStep(compact)).toBe('compact')
    const roomy = withSpacing(base(), 'roomy')
    expect(roomy.spacing).toEqual({ unit: 5, density: 'spacious' })
    expect(spacingStep(roomy)).toBe('roomy')
    expect(spacingStep(base())).toBe('default')
    expect(tokensToThemeCss(roomy)).toContain('--spacing: 0.3125rem;')
  })

  it('reads an in-between unit as the closest step and does not mutate the input', () => {
    const t = base()
    t.spacing.unit = 6
    expect(spacingStep(t)).toBe('roomy')
    withSpacing(t, 'compact')
    expect(t.spacing.unit).toBe(6)
  })
})

describe('tune: corner radius', () => {
  it('sets sm..xl, keeps full, and reads the step back from md', () => {
    const sharp = withRadius(base(), 'sharp')
    expect(sharp.radius).toEqual({ sm: '0px', md: '2px', lg: '4px', xl: '6px', full: '9999px' })
    expect(radiusStep(sharp)).toBe('sharp')
    expect(radiusStep(withRadius(base(), 'pill'))).toBe('pill')
    expect(radiusStep(base())).toBe('round')
  })

  it('understands rem radii', () => {
    const t = base()
    t.radius.md = '1rem'
    expect(radiusStep(t)).toBe('pill')
  })
})

describe('tune: fonts', () => {
  it('sets heading (display) and body (sans) as Google fonts with curated weights', () => {
    const t = withFonts(base(), { heading: 'Fraunces', body: 'DM Sans' })
    expect(t.typography.fonts.display).toEqual({
      family: 'Fraunces',
      googleFont: 'Fraunces',
      weights: [600, 700, 800],
    })
    expect(t.typography.fonts.sans.family).toBe('DM Sans')
    expect(t.typography.fonts.mono).toEqual(DEFAULT_TOKENS.typography.fonts.mono)
    expect(fontPair(t)).toBe('Fraunces + DM Sans')
    expect(fontPair(base())).toBe('Inter')
  })

  it('changes only what is given', () => {
    const t = withFonts(base(), { body: 'Lora' })
    expect(t.typography.fonts.display).toEqual(DEFAULT_TOKENS.typography.fonts.display)
  })

  it('lists the current font first when it is not curated', () => {
    expect(fontChoices(HEADING_FONTS, 'Inter')).toBe(HEADING_FONTS)
    const list = fontChoices(HEADING_FONTS, 'Syne')
    expect(list[0]!.family).toBe('Syne')
    expect(list).toHaveLength(HEADING_FONTS.length + 1)
  })
})

describe('tune: accent colour', () => {
  it('sets primary, a readable foreground and the ring', () => {
    const t = withAccent(base(), '#FACC15')
    expect(t.colors.primary).toBe('#facc15')
    expect(t.colors.ring).toBe('#facc15')
    expect(contrastRatio(t.colors.primary, t.colors['primary-foreground'])).toBeGreaterThan(4.5)
    expect(accentOf(t)).toBe('#facc15')
  })

  it('updates dark overrides too, and ignores invalid colours', () => {
    const t = base()
    t.darkColors = { background: '#000000', primary: '#111111' }
    const next = withAccent(t, '#e11d48')
    expect(next.darkColors?.primary).toBe('#e11d48')
    expect(next.darkColors?.background).toBe('#000000')
    expect(withAccent(t, 'not a colour')).toBe(t)
  })

  it('offers the system colour first without duplicates', () => {
    const list = accentChoices('#4F46E5')
    expect(list[0]).toBe('#4f46e5')
    expect(list.filter((c) => c === '#4f46e5')).toHaveLength(1)
  })
})

describe('tune: light / dark preview', () => {
  it('returns the tokens unchanged for their own appearance', () => {
    const t = base()
    expect(appearanceOf(t)).toBe('light')
    expect(forAppearance(t, 'light')).toBe(t)
  })

  it('uses the system dark colours when it has them', () => {
    const t = base()
    t.darkColors = { background: '#050505', foreground: '#fafafa' }
    const dark = forAppearance(t, 'dark')
    expect(dark.colors.background).toBe('#050505')
    expect(dark.colors.primary).toBe(t.colors.primary)
  })

  it('derives a dark palette (and a light one for dark systems) with readable text', () => {
    const dark = forAppearance(base(), 'dark')
    expect(appearanceOf(dark)).toBe('dark')
    expect(contrastRatio(dark.colors.foreground, dark.colors.background)).toBeGreaterThan(7)
    expect(dark.colors.primary).toBe(DEFAULT_TOKENS.colors.primary)

    const midnight = getPreset('midnight')!.tokens
    expect(appearanceOf(midnight)).toBe('dark')
    const light = forAppearance(midnight, 'light')
    expect(appearanceOf(light)).toBe('light')
    expect(contrastRatio(light.colors.foreground, light.colors.background)).toBeGreaterThan(7)
  })

  it('keeps extra named colours', () => {
    const t = base()
    t.colors['chart-1'] = '#123456'
    expect(forAppearance(t, 'dark').colors['chart-1']).toBe('#123456')
  })
})

it('palette dots go from background to foreground', () => {
  const dots = paletteDots(base())
  expect(dots).toHaveLength(5)
  expect(dots[0]).toBe(DEFAULT_TOKENS.colors.background)
  expect(dots[4]).toBe(DEFAULT_TOKENS.colors.foreground)
})
