import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from '../design-system/defaults'
import { findTokenViolations } from '../ai/tokens'
import { sanitizeScreenHtml } from '../html/sanitize'
import { MOCK_MICROFLOW_WAYS, mockWayAnswer } from './patterns'
import { MICROFLOW_PATTERNS, MICROFLOW_TEMPLATES, getMicroflowTemplate } from './templates'
import { normalizePrototypeScript } from './prototype'

const all = [
  ...MICROFLOW_TEMPLATES.map((t) => ({ name: t.name, html: t.html, script: t.script })),
  ...MOCK_MICROFLOW_WAYS.map((w) => ({ name: `mock ${w.name}`, html: w.html, script: w.script })),
]

const hooks = (script: string) => [
  ...new Set([...script.matchAll(/data-part="([a-z-]+)"/g)].map((m) => m[1]!)),
]

describe.each(all)('$name', ({ html, script }) => {
  it('stays on the design system', () => {
    expect(findTokenViolations(html, DEFAULT_TOKENS)).toEqual([])
  })

  it('keeps its prototype hooks through the sanitiser', () => {
    const count = (s: string) => (s.match(/data-part=/g) ?? []).length
    expect(count(html)).toBeGreaterThan(0)
    expect(count(sanitizeScreenHtml(html))).toBe(count(html))
    expect(html).not.toMatch(/<script|<style|\son[a-z]+=/i)
  })

  it('has a script that only looks up hooks that exist', () => {
    expect(normalizePrototypeScript(script)).toBe(script)
    const used = hooks(script)
    expect(used.length).toBeGreaterThan(0)
    for (const h of used) expect(html).toContain(`data-part="${h}"`)
    // Plain JS that parses (no template literals needed, no network).
    expect(() => new Function(script)).not.toThrow()
    expect(script).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|localStorage|\beval\(/)
  })

  it('respects reduced motion', () => {
    expect(html + script).toMatch(/motion-reduce:|prefers-reduced-motion/)
  })
})

describe('microflow templates', () => {
  it('include Variant’s own variants picker with sliding tabs along the bottom', () => {
    const t = getMicroflowTemplate('variants-picker')!
    expect(t.name).toBe('Variant: variants picker')
    expect(t.html.match(/data-part="tab"/g)).toHaveLength(3)
    expect(t.html).toContain('<nav')
    expect(t.script).toContain('indicator')
  })

  it('give the mock three distinct ways in pattern order', () => {
    expect(MOCK_MICROFLOW_WAYS.map((w) => w.name)).toEqual(
      MICROFLOW_PATTERNS.slice(0, 3).map((p) => p.name),
    )
    expect(new Set(MOCK_MICROFLOW_WAYS.map((w) => w.html)).size).toBe(3)
    expect(new Set(MOCK_MICROFLOW_WAYS.map((w) => w.script)).size).toBe(3)
  })

  it('answer in the model format: the screen block, then a ```js block', () => {
    const text = mockWayAnswer(MOCK_MICROFLOW_WAYS[2]!)
    expect(text).toMatch(/^<screen name="Carousel" rationale="[^"]+">[\s\S]*<\/screen>\n\n```js\n/)
    expect(text.trimEnd().endsWith('```')).toBe(true)
  })

  it('the carousel way reports its slide on the root (data-active-index)', () => {
    const w = MOCK_MICROFLOW_WAYS[2]!
    expect(w.html).toContain('data-active-index="0"')
    expect(w.script).toContain('root.dataset.activeIndex')
  })
})

describe('the prototypes play', () => {
  /** Mount the html and run its script, as the prototype frame does. */
  const play = (html: string, script: string) => {
    document.body.innerHTML = html
    new Function(script)()
    return document.querySelector<HTMLElement>('[data-part="root"]')!
  }

  it('every one runs and survives a click on each button', () => {
    for (const t of all) {
      play(t.html, t.script)
      document.querySelectorAll<HTMLElement>('button').forEach((b) => b.click())
    }
  })

  it('the carousel way follows a drag and snaps to the next slide', () => {
    const w = MOCK_MICROFLOW_WAYS[2]!
    const root = play(w.html, w.script)
    const viewport = root.querySelector('[data-part="viewport"]')!
    const pointer = (type: string, x: number) =>
      viewport.dispatchEvent(new PointerEvent(type, { clientX: x, pointerId: 1, bubbles: true }))
    pointer('pointerdown', 300)
    pointer('pointermove', 200)
    const track = root.querySelector<HTMLElement>('[data-part="track"]')!
    expect(track.style.transform).toContain('-100px')
    pointer('pointerup', 120)
    expect(root.dataset.activeIndex).toBe('1')
    expect(root.querySelectorAll('[data-part="dot"]')[1]!.getAttribute('data-state')).toBe('active')
    root.querySelector<HTMLElement>('[data-part="next"]')!.click()
    expect(root.dataset.activeIndex).toBe('2')
  })

  it('the variants picker’s tabs switch the panel', () => {
    const t = getMicroflowTemplate('variants-picker')!
    const root = play(t.html, t.script)
    root.querySelectorAll<HTMLElement>('[data-part="tab"]')[2]!.click()
    expect(root.dataset.activeIndex).toBe('2')
    expect(root.querySelectorAll('[data-part="panel"]')[2]!.getAttribute('data-state')).toBe(
      'active',
    )
  })
})
