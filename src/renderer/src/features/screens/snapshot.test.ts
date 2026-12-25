import { describe, expect, it } from 'vitest'
import { prepareSnapshotCss, toSnapshot } from './snapshot'

describe('prepareSnapshotCss', () => {
  it('turns width media queries into container queries and keeps the rest', () => {
    const css = prepareSnapshotCss(
      '@media (width >= 48rem){.md\\:flex{display:flex}}' +
        '@media screen and (min-width: 640px){.a{b:c}}' +
        '@media (hover: hover){.h:hover{x:y}}' +
        '@media (prefers-color-scheme: dark){.d{x:y}}',
    )
    expect(css).toContain('@container dv-frame (width >= 48rem) {')
    expect(css).toContain('@container dv-frame (min-width: 640px) {')
    expect(css).toContain('@media (hover: hover)')
    expect(css).toContain('@media (prefers-color-scheme: dark)')
  })

  it('maps viewport units to the host and :root to :host', () => {
    const css = prepareSnapshotCss(
      ':root{--x:1}.h-screen{height:100vh}.h-d{height:100dvh}.w{width:50vw}',
    )
    expect(css).toContain(':host{--x:1}')
    expect(css).toContain('height:calc(100 * var(--dv-vh, 1vh))')
    expect(css.match(/var\(--dv-vh/g)).toHaveLength(2)
    expect(css).toContain('width:50cqw')
  })

  it('removes imports and unsafe urls but keeps https images and scroll-behavior', () => {
    const css = prepareSnapshotCss(
      '@import url(https://evil.com/x.css);.a{background:url(javascript:alert(1))}' +
        '.b{background-image:url("https://images.unsplash.com/a.jpg")}.c{scroll-behavior:smooth}',
    )
    expect(css).not.toContain('@import')
    expect(css).not.toContain('javascript')
    expect(css).toContain('url("https://images.unsplash.com/a.jpg")')
    expect(css).toContain('scroll-behavior:smooth')
  })
})

describe('toSnapshot', () => {
  it('sanitises the html and only keeps https font urls', () => {
    const snap = toSnapshot(
      {
        html: '<img src="x" onerror="steal()"><p>hi</p>',
        css: '',
        fontsUrl: 'http://fonts.example.com/x.css',
        viewportWidth: 390,
        viewportHeight: 844,
        scrollY: -5,
        contentHeight: 2000,
      },
      42,
    )
    expect(snap.html).not.toContain('onerror')
    expect(snap.html).toContain('<p>hi</p>')
    expect(snap.fontsUrl).toBeNull()
    expect(snap.scrollY).toBe(0)
    expect(snap.takenAt).toBe(42)
  })
})
