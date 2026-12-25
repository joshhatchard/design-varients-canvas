import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from './defaults'
import { applyChanges, diffTokens } from './diff'
import { getPreset } from './presets'

describe('token diff', () => {
  it('lists each changed value with a readable label', () => {
    const after = structuredClone(DEFAULT_TOKENS)
    after.colors.primary = '#2f5bff'
    after.radius.md = '12px'
    after.typography.fonts.display = { family: 'Fraunces', googleFont: 'Fraunces', weights: [600] }
    const d = diffTokens(DEFAULT_TOKENS, after)
    expect(d.map((c) => c.label)).toEqual(
      expect.arrayContaining(['primary', 'radius/md', 'font/display']),
    )
    const primary = d.find((c) => c.path === 'colors.primary')!
    expect(primary).toMatchObject({
      section: 'colors',
      kind: 'color',
      before: '#4f46e5',
      after: '#2f5bff',
    })
  })

  it('applies only the ticked changes, moving fonts as a whole', () => {
    const after = structuredClone(DEFAULT_TOKENS)
    after.colors.primary = '#2f5bff'
    after.colors.foreground = '#222222'
    after.typography.fonts.display = { family: 'Fraunces', googleFont: 'Fraunces', weights: [600] }
    const next = applyChanges(DEFAULT_TOKENS, after, [
      'colors.primary',
      'typography.fonts.display.family',
    ])
    expect(next.colors.primary).toBe('#2f5bff')
    expect(next.colors.foreground).toBe(DEFAULT_TOKENS.colors.foreground)
    expect(next.typography.fonts.display).toEqual({
      family: 'Fraunces',
      googleFont: 'Fraunces',
      weights: [600],
    })
  })

  it('handles removing dark mode', () => {
    const before = getPreset('neutral')!.tokens
    const withDark = { ...structuredClone(before), darkColors: { background: '#000000' } }
    const d = diffTokens(withDark, before)
    expect(d).toHaveLength(1)
    expect(applyChanges(withDark, before, [d[0]!.path]).darkColors).toEqual({})
  })
})
