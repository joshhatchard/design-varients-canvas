import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frameRuntime } from './frame-runtime'
import { morphChildren } from './morph'

type Posted = Record<string, unknown> & { type: string; frameId: string }

let n = 0
let frameId = ''
let posted: Posted[] = []
const fromApp = (data: Record<string, unknown>) =>
  window.dispatchEvent(new MessageEvent('message', { data: { target: 'dv-frame', ...data } }))
const ofType = (t: string) => posted.filter((m) => m.frameId === frameId && m.type === t)
const el = (id: string) => document.querySelector(`[data-dv-id="${id}"]`) as HTMLElement

/** Boxes by id: [x, y, width, height]. */
const place = (rects: Record<string, [number, number, number, number]>) => {
  for (const [id, r] of Object.entries(rects))
    el(id).getBoundingClientRect = () => new DOMRect(...r)
}
const pointer = (type: string, target: Element, x: number, y: number) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
    }),
  )
/** Moves the pointer over an element (layout is faked, so say which one is under it). */
const over = (id: string, x: number, y: number) => {
  document.elementFromPoint = () => el(id)
  pointer('pointermove', el(id), x, y)
}

beforeEach(() => {
  frameId = `scr_drag:canvas_${n++}`
  posted = []
  document.body.innerHTML =
    '<div id="dv-root"><main data-dv-id="el_main01"><h1 data-dv-id="el_head01">Hello</h1><p data-dv-id="el_para01">Text</p><nav data-dv-id="el_nav001"><a data-dv-id="el_link01">One</a><a data-dv-id="el_link02">Two</a></nav><div data-dv-id="el_empt01"></div></main></div>'
  place({
    el_main01: [0, 0, 400, 400],
    el_head01: [20, 20, 360, 40],
    el_para01: [20, 80, 360, 40],
    el_nav001: [20, 140, 360, 40],
    el_link01: [40, 150, 100, 20],
    el_link02: [160, 150, 100, 20],
    el_empt01: [20, 200, 360, 100],
  })
  vi.spyOn(window, 'postMessage').mockImplementation((m: unknown) => {
    posted.push(m as Posted)
  })
  frameRuntime({ frameId, interactive: false }, morphChildren)
  fromApp({ type: 'highlight', elementId: 'el_head01', movable: true })
})
afterEach(() => vi.restoreAllMocks())

describe('frame runtime element drag', () => {
  it('shows where the element lands and reports the move, without a click', () => {
    pointer('pointerdown', el('el_head01'), 50, 40)
    over('el_para01', 50, 115)
    expect(ofType('element-drag').at(-1)).toMatchObject({
      drop: { x: 20, y: 120, width: 360, height: 0 },
    })
    pointer('pointerup', el('el_para01'), 50, 115)
    expect(ofType('element-drag').at(-1)).toMatchObject({ drop: null })
    expect(ofType('element-move')).toEqual([
      expect.objectContaining({ elementId: 'el_head01', targetId: 'el_para01', place: 'after' }),
    ])
    el('el_para01').dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(ofType('select')).toHaveLength(0)
  })

  it('draws a vertical line in a row, and fills an empty container', () => {
    fromApp({ type: 'highlight', elementId: 'el_link01', movable: true })
    pointer('pointerdown', el('el_link01'), 50, 160)
    over('el_link02', 250, 160)
    expect(ofType('element-drag').at(-1)).toMatchObject({
      drop: { x: 260, y: 150, width: 0, height: 20 },
    })
    over('el_empt01', 100, 250)
    pointer('pointerup', el('el_empt01'), 100, 250)
    expect(ofType('element-move').at(-1)).toMatchObject({
      elementId: 'el_link01',
      targetId: 'el_empt01',
      place: 'inside',
    })
  })

  it('has no drop where the element already is, and Escape cancels', () => {
    pointer('pointerdown', el('el_head01'), 50, 40)
    over('el_para01', 50, 85)
    expect(ofType('element-drag')).toHaveLength(0)
    over('el_para01', 50, 115)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(ofType('element-drag').at(-1)).toMatchObject({ drop: null })
    pointer('pointerup', el('el_para01'), 50, 115)
    expect(ofType('element-move')).toHaveLength(0)
    expect(ofType('keydown')).toHaveLength(0)
  })

  it('moves an element with a fixed spot freely; Escape puts it back', () => {
    el('el_empt01').setAttribute('style', 'position:absolute;left:20px;top:200px')
    fromApp({ type: 'highlight', elementId: 'el_empt01', movable: true })
    pointer('pointerdown', el('el_empt01'), 50, 250)
    over('el_empt01', 80, 240)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(el('el_empt01').style.left).toBe('20px')
    expect(ofType('element-place')).toHaveLength(0)

    pointer('pointerdown', el('el_empt01'), 50, 250)
    over('el_empt01', 80, 240)
    pointer('pointerup', el('el_empt01'), 80, 240)
    expect(ofType('element-place')).toEqual([
      expect.objectContaining({ elementId: 'el_empt01', x: 50, y: 190 }),
    ])
    expect(ofType('element-drag')).toHaveLength(0)
    expect(ofType('element-move')).toHaveLength(0)
  })

  it('leaves presses alone: a click, an unselected element, the page root, a fixed frame', () => {
    pointer('pointerdown', el('el_head01'), 50, 40)
    pointer('pointermove', el('el_head01'), 52, 41)
    pointer('pointerup', el('el_head01'), 52, 41)
    el('el_head01').dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(ofType('select')).toHaveLength(1)

    pointer('pointerdown', el('el_para01'), 50, 100)
    over('el_empt01', 100, 250)
    pointer('pointerup', el('el_empt01'), 100, 250)

    fromApp({ type: 'highlight', elementId: 'el_main01', movable: true })
    pointer('pointerdown', el('el_main01'), 5, 5)
    over('el_empt01', 100, 250)
    pointer('pointerup', el('el_empt01'), 100, 250)

    fromApp({ type: 'highlight', elementId: 'el_head01' })
    pointer('pointerdown', el('el_head01'), 50, 40)
    over('el_empt01', 100, 250)
    pointer('pointerup', el('el_empt01'), 100, 250)
    expect(ofType('element-drag')).toHaveLength(0)
    expect(ofType('element-move')).toHaveLength(0)
  })
})
