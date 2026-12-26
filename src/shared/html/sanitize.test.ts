import { describe, expect, it } from 'vitest'
import { isSafeLinkUrl, isSafeMediaUrl, sanitizeScreenHtml, sanitizeStyle } from './sanitize'

describe('sanitizeScreenHtml', () => {
  it('removes scripts, frames, styles and other active elements with their contents', () => {
    const out = sanitizeScreenHtml(
      '<main><script>alert(1)</script><iframe></iframe><style>body{}</style>' +
        '<object data="x"></object><embed src="x"><link rel="stylesheet"><p>ok</p></main>',
    )
    expect(out).toBe('<main><p>ok</p></main>')
  })

  it('removes event handlers and dangerous attributes but keeps the rest', () => {
    const out = sanitizeScreenHtml(
      '<button class="bg-primary" data-dv-id="el_abc123" onclick="x()" onMouseOver="y()" formaction="https://e.vil">Go</button>',
    )
    expect(out).toBe('<button class="bg-primary" data-dv-id="el_abc123">Go</button>')
  })

  it('drops javascript: and data: links but keeps safe ones', () => {
    const out = sanitizeScreenHtml(
      '<a href="javascript:alert(1)">a</a><a href=" JaVa\tscript:x">b</a><a href="data:text/html,x">c</a>' +
        '<a href="#pricing">d</a><a href="/about">e</a><a href="https://x.com">f</a><a href="mailto:a@b.co">g</a>',
    )
    expect(out).toBe(
      '<a>a</a><a>b</a><a>c</a><a href="#pricing">d</a><a href="/about">e</a><a href="https://x.com">f</a><a href="mailto:a@b.co">g</a>',
    )
  })

  it('keeps https and data images, drops http and other schemes', () => {
    const out = sanitizeScreenHtml(
      '<img src="https://images.unsplash.com/a.jpg"><img src="http://x.com/a.jpg"><img src="data:image/png;base64,AAA"><img src="file:///etc/passwd">',
    )
    expect(out).toBe(
      '<img src="https://images.unsplash.com/a.jpg"><img><img src="data:image/png;base64,AAA"><img>',
    )
  })

  it('honours an image host allow-list', () => {
    const opts = { imageHosts: ['unsplash.com'] }
    expect(isSafeMediaUrl('https://images.unsplash.com/a.jpg', opts)).toBe(true)
    expect(isSafeMediaUrl('https://evil.com/unsplash.com.jpg', opts)).toBe(false)
    expect(isSafeMediaUrl('https://notunsplash.com/a.jpg', opts)).toBe(false)
  })

  it('filters srcset candidates', () => {
    const out = sanitizeScreenHtml(
      '<img srcset="https://a.com/1.jpg 1x, http://b.com/2.jpg 2x, https://a.com/3.jpg 3x">',
    )
    expect(out).toBe('<img srcset="https://a.com/1.jpg 1x, https://a.com/3.jpg 3x">')
  })

  it('cleans inline styles', () => {
    expect(sanitizeStyle('width: 10px; background: url(javascript:alert(1))')).toBeNull()
    expect(sanitizeStyle('background-image: url("http://x.com/a.png")')).toBe(
      'background-image: none',
    )
    expect(sanitizeStyle("background-image: url('https://x.com/a.png')")).toBe(
      "background-image: url('https://x.com/a.png')",
    )
    expect(sanitizeStyle('x: expression(alert(1))')).toBeNull()
    expect(sanitizeStyle('scroll-behavior: smooth')).toBe('scroll-behavior: smooth')
    expect(sanitizeStyle('behavior: url(x.htc)')).toBeNull()
  })

  it('keeps inline SVG but removes animation elements and external use', () => {
    const out = sanitizeScreenHtml(
      '<svg viewBox="0 0 10 10"><path d="M0 0h10"></path><set attributeName="href" to="javascript:x"></set>' +
        '<use href="https://e.vil/x.svg#a"></use><use href="#icon"></use><foreignObject><p>x</p></foreignObject></svg>',
    )
    expect(out).toContain('<path d="M0 0h10"></path>')
    expect(out).toContain('<use href="#icon"></use>')
    expect(out).not.toMatch(/<set|foreignobject|e\.vil/i)
  })

  it('removes comments and target attributes', () => {
    expect(sanitizeScreenHtml('<!-- hi --><a href="#x" target="_blank">x</a>')).toBe(
      '<a href="#x">x</a>',
    )
  })

  it('link checks', () => {
    expect(isSafeLinkUrl('//evil.com')).toBe(false)
    expect(isSafeLinkUrl('tel:+61400000000')).toBe(true)
    expect(isSafeLinkUrl('vbscript:x')).toBe(false)
  })
})

describe('microflow attributes', () => {
  it('keeps the vocabulary with valid values', () => {
    const html =
      '<div data-dv-id="el_abc123" data-dv-name="slides" data-dv-state="active"><button data-dv-action="next:slides select:dots">Next</button></div>'
    expect(sanitizeScreenHtml(html)).toBe(html)
  })

  it('drops values outside the strict patterns', () => {
    const out = sanitizeScreenHtml(
      '<div data-dv-name="Bad Name" data-dv-state="hacked"><button data-dv-action="eval:x">a</button><button data-dv-action="toggle:menu;alert(1)">b</button><button data-dv-action="javascript:alert(1)">c</button></div>',
    )
    expect(out).not.toContain('data-dv-name')
    expect(out).not.toContain('data-dv-state')
    expect(out).not.toContain('data-dv-action')
  })

  it('drops unknown data-dv-* attributes but leaves other data attributes alone', () => {
    const out = sanitizeScreenHtml(
      '<div data-dv-run="x" data-dv-fonts="y" data-kind="card">a</div>',
    )
    expect(out).toBe('<div data-kind="card">a</div>')
  })

  it('allows at most four actions', () => {
    const four = 'show:a hide:b toggle:c next:d'
    expect(sanitizeScreenHtml(`<button data-dv-action="${four}">x</button>`)).toContain(four)
    expect(sanitizeScreenHtml(`<button data-dv-action="${four} prev:e">x</button>`)).not.toContain(
      'data-dv-action',
    )
  })
})
