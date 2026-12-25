import { describe, expect, it } from 'vitest'
import { createMockProvider } from '../ai/providers/mock'
import { createDesignSystem, DEFAULT_TOKENS } from './defaults'
import { designSystemChangePrompt, parseDesignSystemChange } from './prompt'

describe('change by prompt', () => {
  it('builds a prompt with the current tokens and scope', () => {
    const ds = createDesignSystem()
    const p = designSystemChangePrompt({ ds, request: 'warmer', section: 'colors' })
    expect(p.prompt).toContain('"primary"')
    expect(p.prompt).toContain('Change ONLY the "colors" section')
  })

  it('parses and sanitises the answer, merging only the section', () => {
    const next = structuredClone(DEFAULT_TOKENS)
    next.colors.primary = '#ea580c'
    next.radius.md = '0px'
    const text = 'Sure!\n```json\n' + JSON.stringify({ summary: 'Warmer', tokens: next }) + '\n```'
    const r = parseDesignSystemChange(text, DEFAULT_TOKENS, 'colors')
    expect(r.summary).toBe('Warmer')
    expect(r.tokens.colors.primary).toBe('#ea580c')
    expect(r.tokens.radius.md).toBe(DEFAULT_TOKENS.radius.md)
  })

  it('throws on unreadable answers', () => {
    expect(() => parseDesignSystemChange('no json here', DEFAULT_TOKENS)).toThrow()
  })

  it('works end to end with the mock provider', async () => {
    const ds = createDesignSystem()
    const p = designSystemChangePrompt({ ds, request: 'bolder' })
    const res = await createMockProvider({ delayMs: 0 }).run(
      { runId: 'r', provider: 'mock', ...p },
      () => {},
      new AbortController().signal,
    )
    const r = parseDesignSystemChange(res.text, ds.tokens)
    expect(r.tokens.colors.primary).toMatch(/^#[0-9a-f]{6}$/)
  })
})
