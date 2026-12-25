import { describe, expect, it } from 'vitest'
import {
  describeElement,
  getElementHtml,
  isElementId,
  listElementIds,
  normalizeScreenHtml,
  replaceElement,
} from './element-ids'

describe('element ids', () => {
  it('assigns ids to every element and strips scripts', () => {
    const out = normalizeScreenHtml('<main><h1>Hi</h1><script>alert(1)</script><p>x</p></main>')
    const ids = listElementIds(out)
    expect(ids).toHaveLength(3)
    expect(ids.every(isElementId)).toBe(true)
    expect(out).not.toContain('script')
  })

  it('keeps existing valid ids and fixes duplicates', () => {
    const out = normalizeScreenHtml(
      '<div data-dv-id="el_aaaaaa"><span data-dv-id="el_aaaaaa"></span><b data-dv-id="nope"></b></div>',
    )
    const ids = listElementIds(out)
    expect(ids[0]).toBe('el_aaaaaa')
    expect(new Set(ids).size).toBe(3)
  })

  it('replaces an element subtree and keeps its id', () => {
    const base = '<main data-dv-id="el_root01"><button data-dv-id="el_btn001">Go</button></main>'
    const out = replaceElement(base, 'el_btn001', '<a class="x">Start</a>')
    expect(getElementHtml(out, 'el_btn001')).toContain('Start')
    expect(describeElement(out, 'el_btn001')).toBe('a "Start"')
  })
})

describe('element id stability', () => {
  it('sanitises on ingest', () => {
    const out = normalizeScreenHtml('<main><a href="javascript:x()" onclick="y()">x</a></main>')
    expect(out).not.toMatch(/javascript|onclick/)
  })

  it('carries ids over from the previous version when the model drops them', () => {
    const previous =
      '<main data-dv-id="el_main01"><h1 data-dv-id="el_title1">Old</h1>' +
      '<ul data-dv-id="el_list01"><li data-dv-id="el_item01">A</li><li data-dv-id="el_item02">B</li></ul></main>'
    const edited =
      '<main data-dv-id="el_main01"><h1>New title</h1><ul data-dv-id="el_list01"><li>A</li><li>B2</li><li>C</li></ul></main>'
    const out = normalizeScreenHtml(edited, { previous })
    expect(getElementHtml(out, 'el_title1')).toContain('New title')
    expect(getElementHtml(out, 'el_item01')).toContain('A')
    expect(getElementHtml(out, 'el_item02')).toContain('B2')
    const ids = listElementIds(out)
    expect(ids).toHaveLength(6)
    expect(new Set(ids).size).toBe(6)
  })

  it('matches by unique text when an element moved', () => {
    const previous =
      '<div data-dv-id="el_root01"><p data-dv-id="el_para01">Intro</p><button data-dv-id="el_cta001">Get started</button></div>'
    const edited = '<div data-dv-id="el_root01"><button>Get started</button><p>Intro</p></div>'
    const out = normalizeScreenHtml(edited, { previous })
    expect(describeElement(out, 'el_cta001')).toBe('button "Get started"')
    expect(describeElement(out, 'el_para01')).toBe('p "Intro"')
  })

  it('never reuses an id that is already present elsewhere in the new markup', () => {
    const previous = '<div data-dv-id="el_root01"><span data-dv-id="el_span01">a</span></div>'
    const edited = '<div data-dv-id="el_root01"><span>a</span><b data-dv-id="el_span01">b</b></div>'
    const out = normalizeScreenHtml(edited, { previous })
    expect(listElementIds(out).filter((id) => id === 'el_span01')).toHaveLength(1)
    expect(getElementHtml(out, 'el_span01')).toContain('<b')
  })

  it('element replacement keeps child ids from the original subtree', () => {
    const base =
      '<main data-dv-id="el_root01"><div data-dv-id="el_card01"><h2 data-dv-id="el_head01">Plan</h2><p data-dv-id="el_body01">x</p></div></main>'
    const out = replaceElement(
      base,
      'el_card01',
      '<div class="p-6"><h2>Pro plan</h2><p>y</p></div>',
    )
    expect(getElementHtml(out, 'el_head01')).toContain('Pro plan')
    expect(getElementHtml(out, 'el_body01')).toContain('y')
  })
})
