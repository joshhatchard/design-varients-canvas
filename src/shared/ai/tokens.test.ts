import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from '../design-system/defaults'
import { createMockProvider } from './providers/mock'
import { findTokenViolations, tokenRulesText } from './tokens'

const tokens = structuredClone(DEFAULT_TOKENS)

describe('findTokenViolations', () => {
  it('accepts semantic token utilities, variants and opacity', () => {
    const html = `<main class="bg-background text-foreground md:bg-surface hover:bg-primary/90 border border-border ring-2 ring-ring/50 text-sm shadow-md rounded-lg font-display from-primary to-accent bg-gradient-to-r fill-current stroke-transparent tracking-[var(--tracking-heading)]">
      <p class="text-muted-foreground dark:text-primary-foreground divide-y divide-border placeholder:text-muted-foreground">x</p>
    </main>`
    expect(findTokenViolations(html, tokens)).toEqual([])
  })

  it('flags palette colours, white/black and arbitrary values', () => {
    const html = `<div class="bg-blue-500 hover:text-white text-[#ff0000] border-gray-200/50 font-['Comic_Sans'] bg-black">x</div>`
    const v = findTokenViolations(html, tokens)
    expect(v).toEqual(
      expect.arrayContaining([
        'bg-blue-500 (palette colour)',
        'hover:text-white (use a token, not white)',
        'text-[#ff0000] (arbitrary colour)',
        'border-gray-200/50 (palette colour)',
        "font-['Comic_Sans'] (arbitrary font)",
        'bg-black (use a token, not black)',
      ]),
    )
  })

  it('flags inline colour styles and style tags', () => {
    const html = `<div style="color: #333; padding: 4px"><style>.x{}</style></div><p style="font-family: Arial">a</p>`
    const v = findTokenViolations(html, tokens)
    expect(v.some((x) => x.includes('inline colour'))).toBe(true)
    expect(v.some((x) => x.includes('inline font'))).toBe(true)
    expect(v).toContain('<style> tag')
  })

  it('knows extra colour names added to the system', () => {
    const t = structuredClone(tokens)
    t.colors['brand-2'] = '#123456'
    expect(
      findTokenViolations('<b class="bg-brand-2 text-[var(--color-brand-2)]"></b>', t),
    ).toEqual([])
    expect(findTokenViolations('<b class="text-[var(--color-nope)]"></b>', t)).toEqual([
      'text-[var(--color-nope)] (unknown token nope)',
    ])
  })

  it('the offline mock produces clean screens', async () => {
    const mock = createMockProvider({ delayMs: 0 })
    for (const seed of ['a', 'bb', 'ccc', 'dddd']) {
      const r = await mock.run(
        {
          runId: seed,
          provider: 'mock',
          system: '',
          prompt: `Design the screen "${seed}"\n<screen name=`,
        },
        () => {},
        new AbortController().signal,
      )
      expect(findTokenViolations(r.text, tokens)).toEqual([])
    }
  })
})

describe('tokenRulesText', () => {
  it('lists the real colour tokens, pairing fills and foregrounds', () => {
    const t = tokenRulesText(tokens)
    expect(t).toContain('primary-foreground')
    expect(t).toMatch(/surfaces\/fills: background, surface, primary/)
    expect(t).toContain('Never use Tailwind')
  })
})
