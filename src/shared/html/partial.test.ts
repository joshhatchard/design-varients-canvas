import { describe, expect, it } from 'vitest'
import { toRenderableHtml, trimIncompleteTail } from './partial'

describe('trimIncompleteTail', () => {
  it('cuts a tag that is still being written', () => {
    expect(trimIncompleteTail('<div><p>Hi</p><img src="https://exa')).toBe('<div><p>Hi</p>')
    expect(trimIncompleteTail('<div class="a">Hello <')).toBe('<div class="a">Hello ')
    expect(trimIncompleteTail('<div>x</di')).toBe('<div>x')
  })

  it('does not treat > inside a quoted attribute as the end of the tag', () => {
    expect(trimIncompleteTail('<p>a</p><div title="1 > 0" cla')).toBe('<p>a</p>')
  })

  it('keeps complete markup and text that only looks like a tag', () => {
    expect(trimIncompleteTail('<p>a</p>')).toBe('<p>a</p>')
    expect(trimIncompleteTail('<p>1 < 2 and')).toBe('<p>1 < 2 and')
  })

  it('drops an unfinished entity or comment', () => {
    expect(trimIncompleteTail('<p>Tom &amp; Jerry&nbs')).toBe('<p>Tom &amp; Jerry')
    expect(trimIncompleteTail('<p>a</p><!-- note to self')).toBe('<p>a</p>')
  })
})

describe('toRenderableHtml', () => {
  it('closes open elements and sanitises', () => {
    const out = toRenderableHtml(
      '<main class="p-4"><section><h1 onclick="x()">Hello</h1><p>Body te',
    )
    expect(out).toBe('<main class="p-4"><section><h1>Hello</h1><p>Body te</p></section></main>')
  })

  it('never renders a half-open script', () => {
    expect(toRenderableHtml('<div>ok</div><script>alert(')).toBe('<div>ok</div>')
  })

  it('is stable across growing prefixes of the same document', () => {
    const full =
      '<main data-dv-id="el_root01"><nav data-dv-id="el_nav001"><a href="#a">A</a></nav><p>Long paragraph here</p></main>'
    for (let i = 1; i <= full.length; i++) {
      const out = toRenderableHtml(full.slice(0, i))
      expect(out).not.toMatch(/<[^>]*$/) // never ends inside a tag
    }
    expect(toRenderableHtml(full)).toBe(full)
  })
})
