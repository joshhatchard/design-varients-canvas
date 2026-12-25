import { describe, expect, it } from 'vitest'
import { contrastRatio } from './color'
import { normalizeTokens } from './normalize'
import { PRESETS } from './presets'

describe('presets', () => {
  it('have 16 unique ids and are already normalised', () => {
    expect(PRESETS).toHaveLength(16)
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length)
    for (const p of PRESETS) expect(normalizeTokens(p.tokens, p.tokens)).toEqual(p.tokens)
  })

  it('keep text pairs at AA contrast', () => {
    for (const p of PRESETS) {
      const c = p.tokens.colors
      const pairs: [string, string][] = [
        ['foreground', 'background'],
        ['surface-foreground', 'surface'],
        ['primary-foreground', 'primary'],
        ['secondary-foreground', 'secondary'],
        ['accent-foreground', 'accent'],
        ['muted-foreground', 'background'],
      ]
      for (const [fg, bg] of pairs)
        expect(contrastRatio(c[fg]!, c[bg]!), `${p.id} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
