import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'
import type { DesignTokens } from '../types/design-system'
import { DEFAULT_COMPONENTS, sanitizeClassList, sanitizeComponents } from './components'
import { tokensToThemeCss } from './css'
import { DEFAULT_TOKENS } from './defaults'
import { PRESETS } from './presets'

const require = createRequire(import.meta.url)

/** Compiles the theme the way the screen iframes do (@import "tailwindcss" + our theme). */
async function buildScreenCss(tokens: DesignTokens, candidates: string[]): Promise<string> {
  const loadStylesheet = async (id: string, base: string) => {
    const file =
      id === 'tailwindcss' ? 'index.css' : id.replace(/^tailwindcss\//, '').replace(/^\.\//, '')
    const path = require.resolve(`tailwindcss/${file}`)
    return { path, base, content: readFileSync(path, 'utf8') }
  }

  const compiler = await compile(`@import "tailwindcss";\n${tokensToThemeCss(tokens)}`, {
    base: '/',
    loadStylesheet,
  })
  return compiler.build(candidates)
}

const colorNames = Object.keys(DEFAULT_TOKENS.colors)

describe('component recipes', () => {
  it('keeps token utilities and drops anything else', () => {
    const r = sanitizeClassList(
      'rounded-lg bg-primary hover:bg-primary/90 px-4 py-2.5 bg-red-500 p-[13px] text-[#fff] } evil{ text-sm font-display focus-visible:ring-2',
      colorNames,
    )
    expect(r.valid).toEqual([
      'rounded-lg',
      'bg-primary',
      'hover:bg-primary/90',
      'px-4',
      'py-2.5',
      'text-sm',
      'font-display',
      'focus-visible:ring-2',
    ])
    expect(r.dropped).toEqual(['bg-red-500', 'p-[13px]', 'text-[#fff]', '}', 'evil{'])
  })

  it('fills missing recipes with defaults', () => {
    const c = sanitizeComponents({ card: 'bg-nope' }, colorNames)
    expect(c.card).toBe(DEFAULT_COMPONENTS.card)
    expect(c.buttonPrimary).toBe(DEFAULT_COMPONENTS.buttonPrimary)
  })

  it('compiles every preset with real Tailwind and emits ds-* classes', async () => {
    for (const p of [{ tokens: DEFAULT_TOKENS }, ...PRESETS]) {
      const css = await buildScreenCss(p.tokens, ['ds-btn', 'ds-card', 'ds-input', 'bg-primary'])
      expect(css).toContain('.ds-btn')
      expect(css).toContain('.ds-card')
      expect(css).toContain('.ds-input')
      expect(css).toContain('--color-primary')
    }
  })

  it('still compiles when a recipe holds junk (junk is dropped, not applied)', async () => {
    const tokens = structuredClone(DEFAULT_TOKENS)
    tokens.components = {
      ...DEFAULT_COMPONENTS,
      buttonPrimary: 'bg-primary not-a-class text-mauve-123 px-4 }',
    }
    const css = await buildScreenCss(tokens, ['ds-btn'])
    expect(css).toContain('.ds-btn')
    expect(css).not.toContain('not-a-class')
  })

  it('every class the grammar allows compiles', async () => {
    const sample =
      'block inline-flex items-center justify-between gap-3 space-y-2 w-full min-h-10 p-4 px-2.5 mt-1 text-xs text-7xl text-foreground bg-surface/80 border border-t-2 border-border ring-2 ring-ring ring-offset-2 outline-none outline-2 outline-offset-2 rounded rounded-t-lg rounded-full shadow shadow-lg font-semibold font-mono tracking-tight tracking-[var(--tracking-heading)] leading-relaxed leading-[var(--leading-body)] opacity-50 duration-200 ease-out transition-colors uppercase truncate backdrop-blur-sm hover:bg-primary/90 focus-visible:ring-2 disabled:opacity-50 placeholder:text-muted-foreground md:px-6 dark:bg-background'.split(
        ' ',
      )
    const { valid, dropped } = sanitizeClassList(sample.join(' '), colorNames)
    expect(dropped).toEqual([])
    const tokens = structuredClone(DEFAULT_TOKENS)
    tokens.components = { ...DEFAULT_COMPONENTS, card: valid.join(' ') }
    const css = await buildScreenCss(tokens, ['ds-card'])
    expect(css).toContain('.ds-card')
  })
})
