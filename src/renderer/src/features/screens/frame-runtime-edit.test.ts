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
const key = (k: string, extra: KeyboardEventInit = {}) => {
  const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra })
  ;(document.activeElement ?? document.body).dispatchEvent(ev)
  return ev
}
const heading = () => document.querySelector('h1') as HTMLElement

beforeEach(() => {
  frameId = `scr_edit:canvas_${n++}`
  posted = []
  document.body.innerHTML =
    '<div id="dv-root"><main data-dv-id="el_main01"><h1 data-dv-id="el_head01">Hello <strong data-dv-id="el_bold01">world</strong></h1><div data-dv-id="el_card01"><img data-dv-id="el_img001" alt="x"></div><button data-dv-id="el_btn001">Go</button></main></div>'
  vi.spyOn(window, 'postMessage').mockImplementation((m: unknown) => {
    posted.push(m as Posted)
  })
  frameRuntime({ frameId, interactive: false }, morphChildren)
})
afterEach(() => vi.restoreAllMocks())

describe('frame runtime inline text editing', () => {
  it('makes text editable on edit-text and commits the new inner html on Enter', () => {
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    expect(ofType('text-edit-start').at(-1)).toMatchObject({ elementId: 'el_head01' })
    expect(heading().getAttribute('contenteditable')).toBe('plaintext-only')

    // Keys type into the text instead of reaching the app as shortcuts.
    key('Backspace')
    expect(ofType('keydown')).toHaveLength(0)

    heading().innerHTML = 'Hi <strong data-dv-id="el_bold01">there</strong>'
    const enter = key('Enter')
    expect(enter.defaultPrevented).toBe(true)
    expect(heading().hasAttribute('contenteditable')).toBe(false)
    expect(ofType('text-edit').at(-1)).toEqual(
      expect.objectContaining({
        elementId: 'el_head01',
        html: 'Hi <strong data-dv-id="el_bold01">there</strong>',
      }),
    )
    // After editing, keys go back to being shortcuts.
    key('Delete')
    expect(ofType('keydown').at(-1)).toMatchObject({ key: 'Delete' })
  })

  it('forwards a pasted image to the app, except while editing text', () => {
    const image = new File(['x'], 'a.png', { type: 'image/png' })
    const paste = () => {
      const ev = new Event('paste', { bubbles: true })
      Object.defineProperty(ev, 'clipboardData', { value: { files: [image] } })
      document.body.dispatchEvent(ev)
    }
    paste()
    expect(ofType('paste').at(-1)).toMatchObject({ image })
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    paste()
    expect(ofType('paste')).toHaveLength(1)
  })

  it('Escape cancels and restores the text', () => {
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    heading().textContent = 'oops'
    key('Escape')
    expect(heading().textContent).toBe('Hello world')
    expect(ofType('text-edit').at(-1)).toMatchObject({ elementId: 'el_head01', html: null })
    expect(ofType('keydown')).toHaveLength(0)
  })

  it('reports null when nothing changed, and commits on end-edit', () => {
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    fromApp({ type: 'end-edit' })
    expect(ofType('text-edit').at(-1)).toMatchObject({ html: null })

    fromApp({ type: 'edit-text', elementId: 'el_btn001' })
    document.querySelector('button')!.textContent = 'Start'
    fromApp({ type: 'end-edit' })
    expect(ofType('text-edit').at(-1)).toMatchObject({ elementId: 'el_btn001', html: 'Start' })
  })

  it('refuses elements that hold more than text, and the page root', () => {
    fromApp({ type: 'edit-text', elementId: 'el_card01' })
    fromApp({ type: 'edit-text', elementId: 'el_main01' })
    fromApp({ type: 'edit-text', elementId: 'el_nope01' })
    expect(ofType('text-edit-start')).toHaveLength(0)
  })

  it('a press inside the text places the caret; a press outside commits', () => {
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    const inside = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    document.querySelector('strong')!.dispatchEvent(inside)
    // (Runtimes from earlier tests share this window, so check effects, not defaultPrevented.)
    expect(ofType('text-edit')).toHaveLength(0)
    expect(heading().getAttribute('contenteditable')).toBe('plaintext-only')
    document.querySelector('strong')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(ofType('select')).toHaveLength(0)

    heading().textContent = 'Changed'
    const outside = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    document.querySelector('button')!.dispatchEvent(outside)
    expect(outside.defaultPrevented).toBe(true)
    expect(ofType('text-edit').at(-1)).toMatchObject({ html: 'Changed' })
  })

  it('new html from the app cancels a half-typed edit', () => {
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    heading().textContent = 'half'
    fromApp({
      type: 'set-html',
      html: '<main data-dv-id="el_main01"><h1 data-dv-id="el_head01">From AI</h1></main>',
    })
    expect(ofType('text-edit').at(-1)).toMatchObject({ html: null })
    expect(heading().textContent).toBe('From AI')
    expect(heading().hasAttribute('contenteditable')).toBe(false)
  })

  it('switching to prototype mode ends the edit and ignores edit-text', () => {
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    fromApp({ type: 'set-interactive', interactive: true })
    expect(ofType('text-edit')).toHaveLength(1)
    fromApp({ type: 'edit-text', elementId: 'el_head01' })
    expect(ofType('text-edit-start')).toHaveLength(1)
  })
})
