import { describe, expect, it } from 'vitest'
import { createDesignSystem } from '../design-system/defaults'
import { findTokenViolations } from '../ai/tokens'
import { listElementIds } from './element-ids'
import {
  BLOCKS,
  blankPageHtml,
  duplicateElement,
  insertBlock,
  insertDrawn,
  isBlankPage,
  moveElement,
  pasteElement,
  placeElement,
  removeElement,
  resizableElement,
  resizeElement,
  rootElementIds,
  setElementContent,
} from './edit'

const PAGE =
  '<main data-dv-id="el_main01" class="p-8"><h1 data-dv-id="el_head01">Hello <strong data-dv-id="el_bold01">world</strong></h1><p data-dv-id="el_para01">Text</p></main>'

const ids = (html: string) => listElementIds(html)
const doc = (html: string) => new DOMParser().parseFromString(html, 'text/html').body

describe('blank pages', () => {
  it('makes a valid empty page with an id on its root', () => {
    const html = blankPageHtml()
    expect(ids(html)).toHaveLength(1)
    expect(isBlankPage(html)).toBe(true)
    expect(doc(html).firstElementChild!.className).toContain('bg-background')
  })

  it('tells blank pages from pages with content', () => {
    expect(isBlankPage(PAGE)).toBe(false)
    expect(isBlankPage('<main data-dv-id="el_a0001">Hi</main>')).toBe(false)
    expect(isBlankPage('<main data-dv-id="el_a0001">  </main>')).toBe(true)
  })

  it('lists the root ids', () => {
    expect(rootElementIds(PAGE)).toEqual(['el_main01'])
  })
})

describe('setElementContent (inline text edits)', () => {
  it('replaces the text and keeps every id', () => {
    const out = setElementContent(
      PAGE,
      'el_head01',
      'Hi <strong data-dv-id="el_bold01">there</strong>',
    )!
    const h1 = doc(out).querySelector('[data-dv-id="el_head01"]')!
    expect(h1.textContent).toBe('Hi there')
    expect(ids(out)).toEqual(ids(PAGE))
  })

  it('drops the trailing <br> editing leaves and sanitises the input', () => {
    const out = setElementContent(PAGE, 'el_para01', 'New text<br>')!
    expect(doc(out).querySelector('p')!.innerHTML).toBe('New text')
    const unsafe = setElementContent(PAGE, 'el_para01', 'x<img src=x onerror="alert(1)">')!
    expect(unsafe).not.toContain('onerror')
  })

  it('returns null for a missing element', () => {
    expect(setElementContent(PAGE, 'el_nope01', 'x')).toBeNull()
  })
})

describe('removeElement', () => {
  it('removes the element and its subtree only', () => {
    const out = removeElement(PAGE, 'el_head01')!
    expect(ids(out)).toEqual(['el_main01', 'el_para01'])
  })

  it('keeps the page root', () => {
    expect(removeElement(PAGE, 'el_main01')).toBeNull()
    expect(removeElement(PAGE, 'el_nope01')).toBeNull()
  })
})

describe('duplicateElement', () => {
  it('inserts a copy after the original with fresh ids', () => {
    const res = duplicateElement(PAGE, 'el_head01')!
    const all = ids(res.html)
    expect(all).toHaveLength(6)
    expect(new Set(all).size).toBe(6)
    const main = doc(res.html).querySelector('main')!
    expect(main.children[0]!.getAttribute('data-dv-id')).toBe('el_head01')
    expect(main.children[1]!.getAttribute('data-dv-id')).toBe(res.newId)
    expect(main.children[1]!.textContent).toBe('Hello world')
    expect(res.newId).not.toBe('el_head01')
  })

  it('does not duplicate the page root', () => {
    expect(duplicateElement(PAGE, 'el_main01')).toBeNull()
  })
})

describe('pasteElement', () => {
  const copied = { html: PAGE, elementId: 'el_head01' as const }

  it('pastes after the anchor with fresh ids, leaving the original alone', () => {
    const res = pasteElement(PAGE, copied, 'el_para01')!
    const all = ids(res.html)
    expect(new Set(all).size).toBe(6)
    expect(all.slice(0, 4)).toEqual(ids(PAGE))
    const last = doc(res.html).querySelector('main')!.lastElementChild!
    expect(last.getAttribute('data-dv-id')).toBe(res.newId)
    expect(last.textContent).toBe('Hello world')
  })

  it('goes at the end of another page, also when the anchor is gone or the root', () => {
    const other = '<main data-dv-id="el_othr01"><p data-dv-id="el_othr02">Other</p></main>'
    for (const after of [null, 'el_othr01', 'el_gone01'] as const) {
      const res = pasteElement(other, copied, after)!
      expect(doc(res.html).children).toHaveLength(1)
      const last = doc(res.html).querySelector('main')!.lastElementChild!
      expect(last.getAttribute('data-dv-id')).toBe(res.newId)
    }
  })

  it('refuses a page root', () => {
    expect(pasteElement(PAGE, { html: PAGE, elementId: 'el_main01' })).toBeNull()
  })
})

describe('moveElement', () => {
  it('moves the element with its ids, content and attributes', () => {
    const out = moveElement(PAGE, 'el_head01', 'el_para01', 'after')!
    expect(ids(out)).toEqual(['el_main01', 'el_para01', 'el_head01', 'el_bold01'])
    const before = doc(PAGE).querySelector('h1')!.outerHTML
    expect(doc(out).querySelector('h1')!.outerHTML).toBe(before)
    expect(ids(moveElement(out, 'el_head01', 'el_para01', 'before')!)).toEqual(ids(PAGE))
  })

  it('moves into an empty container', () => {
    const page = PAGE.replace('</main>', '<div data-dv-id="el_empt01"></div></main>')
    const out = moveElement(page, 'el_para01', 'el_empt01', 'inside')!
    expect(doc(out).querySelector('div > p')!.getAttribute('data-dv-id')).toBe('el_para01')
  })

  it('refuses the root, itself and missing ids', () => {
    expect(moveElement(PAGE, 'el_main01', 'el_para01', 'after')).toBeNull()
    expect(moveElement(PAGE, 'el_para01', 'el_main01', 'after')).toBeNull()
    expect(moveElement(PAGE, 'el_head01', 'el_bold01', 'after')).toBeNull()
    expect(moveElement(PAGE, 'el_head01', 'el_nope01', 'after')).toBeNull()
  })
})

describe('insertDrawn and placeElement', () => {
  it('adds a shape at its spot and size, on top, and moves it', () => {
    const res = insertDrawn(PAGE, 'ellipse', { x: 10, y: 20, width: 80, height: 40 })
    expect(ids(res.html)).toEqual([...ids(PAGE), res.newId])
    const shape = doc(res.html).querySelector('main')!.lastElementChild as HTMLElement
    expect(shape.style).toMatchObject({
      position: 'absolute',
      left: '10px',
      top: '20px',
      width: '80px',
      height: '40px',
    })
    const moved = doc(placeElement(res.html, res.newId, -5, 7)!).querySelector('main')!
      .lastElementChild as HTMLElement
    expect(moved.style).toMatchObject({ left: '-5px', top: '7px', width: '80px' })
    expect(placeElement(PAGE, 'el_para01', 1, 1)).toBeNull()
  })

  it('sizes text by its content and uses only token classes', () => {
    const { html } = insertDrawn(blankPageHtml(), 'text', { x: 1, y: 2 })
    expect(doc(html).querySelector('p')!.style.width).toBe('max-content')
    const tokens = createDesignSystem('x').tokens
    for (const kind of ['rect', 'ellipse', 'text'] as const)
      expect(findTokenViolations(insertDrawn('', kind, { x: 0, y: 0 }).html, tokens)).toEqual([])
  })
})

describe('resizeElement', () => {
  it('gives a shape a new box, keeping ids', () => {
    const { html, newId } = insertDrawn(PAGE, 'rect', { x: 10, y: 20, width: 80, height: 40 })
    expect(resizableElement(html, newId)).toMatchObject({ x: 10, y: 20, fixedHeight: true })
    const out = resizeElement(html, newId, { x: 5, y: 6, width: 200, height: 90 })!
    expect(ids(out)).toEqual(ids(html))
    const shape = doc(out).querySelector('main')!.lastElementChild as HTMLElement
    expect(shape.style).toMatchObject({
      position: 'absolute',
      left: '5px',
      top: '6px',
      width: '200px',
      height: '90px',
    })
  })

  it('gives text a width to wrap to and leaves its height to the content', () => {
    const { html, newId } = insertDrawn(blankPageHtml(), 'text', { x: 1, y: 2 })
    expect(resizableElement(html, newId)?.fixedHeight).toBe(false)
    const p = doc(resizeElement(html, newId, { x: 1, y: 2, width: 60 })!).querySelector('p')!
    expect(p.style.width).toBe('60px')
    expect(p.style.height).toBe('')
  })

  it('refuses elements without a fixed spot', () => {
    expect(resizableElement(PAGE, 'el_para01')).toBeNull()
    expect(resizeElement(PAGE, 'el_para01', { x: 0, y: 0, width: 10 })).toBeNull()
  })
})

describe('insertBlock', () => {
  it('inserts after the selected element', () => {
    const res = insertBlock(PAGE, 'button', 'el_head01')!
    const main = doc(res.html).querySelector('main')!
    expect(main.children[1]!.tagName).toBe('BUTTON')
    expect(main.children[1]!.getAttribute('data-dv-id')).toBe(res.newId)
    // Existing ids untouched.
    expect(ids(res.html)).toEqual(expect.arrayContaining(ids(PAGE)))
  })

  it('appends inside the page root when the root or nothing is selected', () => {
    for (const after of ['el_main01', null] as const) {
      const res = insertBlock(PAGE, 'heading', after)!
      const body = doc(res.html)
      expect(body.children).toHaveLength(1)
      expect(body.querySelector('main')!.lastElementChild!.getAttribute('data-dv-id')).toBe(
        res.newId,
      )
    }
  })

  it('fills a blank page, giving every new element an id', () => {
    const res = insertBlock(blankPageHtml(), 'card')!
    expect(isBlankPage(res.html)).toBe(false)
    expect(doc(res.html).querySelectorAll('*:not([data-dv-id])')).toHaveLength(0)
  })

  it('returns null when the anchor is missing', () => {
    expect(insertBlock(PAGE, 'heading', 'el_nope01')).toBeNull()
  })

  it('uses only design-system token classes', () => {
    const tokens = createDesignSystem('x').tokens
    for (const b of BLOCKS) expect(findTokenViolations(b.html, tokens)).toEqual([])
  })
})
