import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from '../design-system/defaults'
import { findTokenViolations } from '../ai/tokens'
import { sanitizeScreenHtml } from '../html/sanitize'
import { MOCK_MICROFLOW_WAYS } from './patterns'
import { MICROFLOW_PATTERNS, MICROFLOW_TEMPLATES, getMicroflowTemplate } from './templates'
import { parseDvActions } from './vocabulary'

const all = [
  ...MICROFLOW_TEMPLATES.map((t) => ({ name: t.name, html: t.html })),
  ...MOCK_MICROFLOW_WAYS.map((w) => ({ name: `mock ${w.name}`, html: w.html })),
]

describe.each(all)('$name', ({ html }) => {
  it('stays on the design system', () => {
    expect(findTokenViolations(html, DEFAULT_TOKENS)).toEqual([])
  })

  it('keeps every interaction through the sanitiser', () => {
    const count = (s: string) => (s.match(/data-dv-(action|name|state)=/g) ?? []).length
    expect(count(html)).toBeGreaterThan(0)
    expect(count(sanitizeScreenHtml(html))).toBe(count(html))
  })

  it('only acts on targets that exist', () => {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
    const names = new Set(
      Array.from(doc.querySelectorAll('[data-dv-name]')).map((el) =>
        el.getAttribute('data-dv-name'),
      ),
    )
    const actions = Array.from(doc.querySelectorAll('[data-dv-action]')).flatMap((el) =>
      parseDvActions(el.getAttribute('data-dv-action')),
    )
    expect(actions.length).toBeGreaterThan(0)
    for (const a of actions) expect(names.has(a.name)).toBe(true)
  })
})

describe('microflow templates', () => {
  it('include Variant’s own variants picker with tabs along the bottom', () => {
    const t = getMicroflowTemplate('variants-picker')!
    expect(t.name).toBe('Variant: variants picker')
    expect(t.html.match(/data-dv-action="select:options"/g)).toHaveLength(3)
    expect(t.html).toContain('<nav')
  })

  it('give the mock three distinct ways in pattern order', () => {
    expect(MOCK_MICROFLOW_WAYS.map((w) => w.name)).toEqual(
      MICROFLOW_PATTERNS.slice(0, 3).map((p) => p.name),
    )
    expect(new Set(MOCK_MICROFLOW_WAYS.map((w) => w.html)).size).toBe(3)
  })
})
