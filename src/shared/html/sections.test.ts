import { describe, expect, it } from 'vitest'
import { appendSections, firstNewElementId } from './sections'
import { listElementIds } from './element-ids'

const page =
  '<main data-dv-id="el_root01"><section data-dv-id="el_hero01"><h1 data-dv-id="el_h1aaaa">Hero</h1></section><footer data-dv-id="el_foot01">Footer</footer></main>'

describe('appendSections', () => {
  it('adds new sections before the footer and keeps existing ids', () => {
    const out = appendSections(
      page,
      '<section class="py-20"><h2>Features</h2></section><section><h2>Pricing</h2></section>',
    )
    const doc = new DOMParser().parseFromString(out, 'text/html')
    const kids = Array.from(doc.querySelector('main')!.children).map((c) => c.textContent)
    expect(kids).toEqual(['Hero', 'Features', 'Pricing', 'Footer'])
    const ids = listElementIds(out)
    expect(ids).toContain('el_hero01')
    expect(ids).toContain('el_h1aaaa')
    expect(ids).toContain('el_foot01')
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('appends at the end when there is no footer', () => {
    const out = appendSections('<main><section>Hero</section></main>', '<section>Next</section>')
    expect(out.indexOf('Hero')).toBeLessThan(out.indexOf('Next'))
  })

  it('rejects an empty fragment', () => {
    expect(() => appendSections(page, '   ')).toThrow()
  })
})

describe('firstNewElementId', () => {
  it('finds where an extended page starts to differ', () => {
    const base =
      '<main data-dv-id="el_main01"><section data-dv-id="el_hero01"></section><footer data-dv-id="el_foot01"></footer></main>'
    const next = base.replace(
      '<footer',
      '<section data-dv-id="el_new001"><h2 data-dv-id="el_new002"></h2></section><footer',
    )
    expect(firstNewElementId(base, next)).toBe('el_new001')
  })

  it('is null when nothing is new or everything is', () => {
    const base = '<main data-dv-id="el_main01"></main>'
    expect(firstNewElementId(base, base)).toBeNull()
    expect(firstNewElementId(base, '<main data-dv-id="el_other1"></main>')).toBeNull()
    expect(firstNewElementId('', base)).toBeNull()
  })
})
