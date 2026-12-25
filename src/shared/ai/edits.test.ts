import { describe, expect, it } from 'vitest'
import { applyEditOps, coerceEditOps } from './edits'

const html = `<main data-dv-id="el_main01"><header data-dv-id="el_head01"><h1 class="text-4xl font-display" data-dv-id="el_h1aaaa">Hello</h1><a href="/x" data-dv-id="el_link01">Go</a></header><section data-dv-id="el_sect01"><p data-dv-id="el_para01">Body</p></section></main>`

describe('coerceEditOps', () => {
  it('keeps valid ops and drops junk', () => {
    const ops = coerceEditOps({
      ops: [
        { op: 'class', id: 'el_h1aaaa', add: ['text-6xl'], remove: ['text-4xl'] },
        { op: 'text', id: 'not-an-id', value: 'x' },
        { op: 'explode', id: 'el_h1aaaa' },
        { op: 'insert', id: 'el_head01', position: 'sideways', html: '<b/>' },
        { op: 'attr', id: 'el_link01', name: 'href', value: '/y' },
      ],
    })
    expect(ops.map((o) => o.op)).toEqual(['class', 'attr'])
  })
})

describe('applyEditOps', () => {
  it('applies class, text, attr, insert and keeps the rest untouched', () => {
    const r = applyEditOps(
      html,
      [
        { op: 'class', id: 'el_h1aaaa', add: ['text-6xl'], remove: ['text-4xl'] },
        { op: 'text', id: 'el_h1aaaa', value: 'Welcome' },
        { op: 'attr', id: 'el_link01', name: 'href', value: '/signup' },
        {
          op: 'insert',
          id: 'el_head01',
          position: 'append',
          html: '<button class="bg-primary">Go</button>',
        },
      ],
      'el_head01',
    )
    expect(r.applied).toBe(4)
    expect(r.skipped).toEqual([])
    expect(r.html).toContain('class="font-display text-6xl"')
    expect(r.html).toContain('>Welcome</h1>')
    expect(r.html).toContain('href="/signup"')
    expect(r.html).toMatch(/<button class="bg-primary" data-dv-id="el_[0-9a-z]+">Go<\/button>/)
    expect(r.html).toContain('<p data-dv-id="el_para01">Body</p>')
  })

  it('refuses ops outside the selected element', () => {
    const r = applyEditOps(html, [{ op: 'text', id: 'el_para01', value: 'nope' }], 'el_head01')
    expect(r.applied).toBe(0)
    expect(r.skipped[0]?.reason).toMatch(/outside/)
    expect(r.html).toContain('>Body<')
  })

  it('refuses removing the selection itself or adding siblings to it', () => {
    const r = applyEditOps(
      html,
      [
        { op: 'remove', id: 'el_head01' },
        { op: 'insert', id: 'el_head01', position: 'after', html: '<p>x</p>' },
      ],
      'el_head01',
    )
    expect(r.applied).toBe(0)
  })

  it('blocks event handlers, style and javascript urls', () => {
    const r = applyEditOps(html, [
      { op: 'attr', id: 'el_link01', name: 'onclick', value: 'x()' },
      { op: 'attr', id: 'el_link01', name: 'style', value: 'color:red' },
      { op: 'attr', id: 'el_link01', name: 'href', value: 'javascript:x()' },
      { op: 'replace', id: 'el_para01', html: '<p onclick="x()">Safe<script>bad()</script></p>' },
    ])
    expect(r.applied).toBe(1)
    expect(r.html).not.toMatch(/onclick|script|javascript|style=/)
    expect(r.html).toContain('<p data-dv-id="el_para01">Safe</p>')
  })

  it('will not set text on an element with children', () => {
    const r = applyEditOps(html, [{ op: 'text', id: 'el_head01', value: 'x' }])
    expect(r.skipped[0]?.reason).toMatch(/children/)
  })
})
