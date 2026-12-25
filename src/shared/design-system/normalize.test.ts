import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from './defaults'
import { changedSections, normalizeTokens, withTokenDefaults } from './normalize'
import { tokensToThemeCss } from './css'

describe('normalizeTokens', () => {
  it('fills missing sections from the base', () => {
    const t = normalizeTokens({ colors: { primary: '#ff0000' } })
    expect(t.colors.primary).toBe('#ff0000')
    expect(t.colors.background).toBe(DEFAULT_TOKENS.colors.background)
    expect(t.typography.baseSize).toBe(16)
    expect(t.components?.buttonPrimary).toContain('bg-primary')
  })

  it('rejects values that could break out of the stylesheet', () => {
    const t = normalizeTokens({
      colors: { primary: 'red; } body { display:none', 'bad name!': '#000', 'brand-2': '#123456' },
      radius: { md: '4px; }', lg: 12 },
      shadows: { md: '0 0 0 red } @import url(x)' },
      typography: { fonts: { sans: { family: 'Evil"; } *{color:red' } }, baseSize: 400 },
    })
    expect(t.colors.primary).toBe(DEFAULT_TOKENS.colors.primary)
    expect(t.colors['brand-2']).toBe('#123456')
    expect(t.colors['bad name!']).toBeUndefined()
    expect(t.radius.md).toBe(DEFAULT_TOKENS.radius.md)
    expect(t.radius.lg).toBe('12px')
    expect(t.shadows.md).toBe(DEFAULT_TOKENS.shadows.md)
    expect(t.typography.fonts.sans.family).toBe(DEFAULT_TOKENS.typography.fonts.sans.family)
    expect(t.typography.baseSize).toBe(24)
    const css = tokensToThemeCss(t)
    expect(css).not.toContain('display:none')
    expect(css).not.toContain('@import')
  })

  it('upgrades old tokens without components', () => {
    const old = structuredClone(DEFAULT_TOKENS)
    delete old.components
    expect(withTokenDefaults(old).components).toBeDefined()
  })

  it('reports changed sections', () => {
    const b = structuredClone(DEFAULT_TOKENS)
    b.radius.md = '0px'
    expect(changedSections(DEFAULT_TOKENS, b)).toEqual(['radius'])
  })
})

describe('saving and loading', () => {
  it('keeps custom component recipes through a project load', async () => {
    const { migrateProject } = await import('../persistence/schema')
    const { createDesignSystem } = await import('./defaults')
    const { PROJECT_SCHEMA_VERSION } = await import('../types/project')
    const p = {
      schemaVersion: PROJECT_SCHEMA_VERSION,
      id: 'prj_test',
      name: 'Test',
      onboarded: true,
      designSystem: createDesignSystem('Test system'),
      screens: [],
      chat: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }
    p.designSystem.tokens.components = {
      ...p.designSystem.tokens.components!,
      buttonPrimary: 'rounded-full bg-accent px-6 py-3',
    }
    const loaded = migrateProject(JSON.parse(JSON.stringify(p)))
    expect(loaded.designSystem.tokens.components?.buttonPrimary).toBe(
      'rounded-full bg-accent px-6 py-3',
    )
  })
})
