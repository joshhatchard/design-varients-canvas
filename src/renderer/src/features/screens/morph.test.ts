import { describe, expect, it } from 'vitest'
import { morphChildren } from './morph'

const frag = (html: string) => {
  const t = document.createElement('template')
  t.innerHTML = html
  return t.content
}
const host = (html: string) => {
  const d = document.createElement('div')
  d.innerHTML = html
  return d
}

describe('morphChildren', () => {
  it('produces the source markup', () => {
    const el = host('<p>a</p><span>b</span><i>gone</i>')
    morphChildren(el, frag('<p class="x">a2</p><span>b</span><b>new</b>'))
    expect(el.innerHTML).toBe('<p class="x">a2</p><span>b</span><b>new</b>')
  })

  it('keeps existing nodes while streamed html grows', () => {
    const el = host('<main><h1>Hello</h1><p>Body te</p></main>')
    const h1 = el.querySelector('h1')
    const p = el.querySelector('p')
    morphChildren(
      el,
      frag('<main><h1>Hello</h1><p>Body text</p><img src="https://a.com/x.png"></main>'),
    )
    expect(el.querySelector('h1')).toBe(h1)
    expect(el.querySelector('p')).toBe(p)
    expect(p!.textContent).toBe('Body text')
    expect(el.querySelector('img')).not.toBeNull()
  })

  it('moves elements by data-dv-id instead of rebuilding them', () => {
    const el = host(
      '<ul><li data-dv-id="el_a00001">A</li><li data-dv-id="el_b00001">B</li><li data-dv-id="el_c00001">C</li></ul>',
    )
    const c = el.querySelector('[data-dv-id="el_c00001"]')
    morphChildren(
      el,
      frag(
        '<ul><li data-dv-id="el_c00001">C</li><li data-dv-id="el_a00001">A</li><li data-dv-id="el_b00001">B!</li></ul>',
      ),
    )
    expect(el.querySelector('li')).toBe(c)
    expect(el.textContent).toBe('CAB!')
    expect(el.querySelectorAll('li')).toHaveLength(3)
  })

  it('replaces an element when its tag changes and removes stale attributes', () => {
    const el = host('<button class="a" disabled>Go</button>')
    morphChildren(el, frag('<a class="b">Go</a>'))
    expect(el.innerHTML).toBe('<a class="b">Go</a>')
    const el2 = host('<div class="a" title="t">x</div>')
    morphChildren(el2, frag('<div class="b">x</div>'))
    expect(el2.innerHTML).toBe('<div class="b">x</div>')
  })

  it('is self-contained so it can be injected with toString()', () => {
    const fn = new Function(`return (${morphChildren.toString()})`)() as typeof morphChildren
    const el = host('<p>a</p>')
    fn(el, frag('<p>b</p><p>c</p>'))
    expect(el.innerHTML).toBe('<p>b</p><p>c</p>')
  })
})
