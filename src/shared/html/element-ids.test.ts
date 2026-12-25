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
