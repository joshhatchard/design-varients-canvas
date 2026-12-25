import { describe, expect, it } from 'vitest'
import { createDesignSystem } from './defaults'
import { currentVersionId, MAX_VERSIONS, recordVersion } from './history'
import { getPreset } from './presets'

describe('version history', () => {
  it('records the original on the first apply, then each applied version', () => {
    const ds = createDesignSystem()
    const midnight = getPreset('midnight')!.tokens
    ds.history = recordVersion(ds, midnight, { label: 'Midnight preset', source: 'preset' })
    expect(ds.history.map((v) => v.label)).toEqual(['Original', 'Midnight preset'])
    expect(ds.history[1]!.sections).toContain('colors')
    ds.tokens = midnight
    expect(currentVersionId(ds)).toBe(ds.history[1]!.id)
  })

  it('skips no-op applies and caps the list, keeping the original', () => {
    const ds = createDesignSystem()
    expect(recordVersion(ds, ds.tokens, { label: 'same', source: 'manual' })).toEqual([])
    for (let i = 0; i < MAX_VERSIONS + 5; i++) {
      const next = structuredClone(ds.tokens)
      next.radius.md = `${i + 1}px`
      ds.history = recordVersion(ds, next, { label: `v${i}`, source: 'manual' })
      ds.tokens = next
    }
    expect(ds.history).toHaveLength(MAX_VERSIONS)
    expect(ds.history![0]!.label).toBe('Original')
    expect(ds.history!.at(-1)!.label).toBe(`v${MAX_VERSIONS + 4}`)
  })
})
