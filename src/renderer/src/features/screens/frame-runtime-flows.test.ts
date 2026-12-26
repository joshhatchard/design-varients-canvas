import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frameRuntime } from './frame-runtime'
import { morphChildren } from './morph'

// Microflow interactions (shared/microflows/vocabulary.ts) run by the frame runtime.
// Its own file: every runtime made here stays subscribed to this window, and
// select-mode runtimes from other tests would swallow the clicks.

type Posted = Record<string, unknown> & { type: string; frameId: string }

let n = 0
let frameId = ''
let posted: Posted[] = []
const fromApp = (data: Record<string, unknown>) =>
  window.dispatchEvent(new MessageEvent('message', { data: { target: 'dv-frame', ...data } }))
const ofType = (t: string) => posted.filter((m) => m.frameId === frameId && m.type === t)
const $ = (sel: string) => document.querySelector(sel) as HTMLElement
const state = (sel: string) => $(sel).getAttribute('data-dv-state')
const states = (sel: string) =>
  Array.from(document.querySelectorAll(sel)).map((el) => el.getAttribute('data-dv-state'))
const click = (sel: string) =>
  $(sel).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))

const PAGE = `<main data-dv-id="el_main01">
  <button id="menu-btn" data-dv-action="toggle:menu">Menu</button>
  <div id="menu" data-dv-name="menu" class="hidden data-[dv-state=open]:block">Items</div>
  <button id="open" data-dv-action="show:menu">Open</button>
  <button id="close" data-dv-action="hide:menu">Close</button>
  <div data-dv-name="slides"><section>1</section><section>2</section><section>3</section></div>
  <button id="prev" data-dv-action="prev:slides">Prev</button>
  <button id="next" data-dv-action="next:slides">Next</button>
  <nav><button class="dot" data-dv-action="select:slides">a</button><button class="dot" data-dv-action="select:slides">b</button><button class="dot" data-dv-action="select:slides">c</button></nav>
  <a id="bad" href="#" data-dv-action="toggle:Menu!">bad</a>
</main>`

beforeEach(() => {
  frameId = `scr_flow:var_${n++}`
  posted = []
  document.body.innerHTML = `<div id="dv-root">${PAGE}</div>`
  vi.spyOn(window, 'postMessage').mockImplementation((m: unknown) => {
    posted.push(m as Posted)
  })
})
afterEach(() => vi.restoreAllMocks())

describe('microflow interactions', () => {
  it('fills in starting states: first item active, panels closed', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    expect(state('#menu')).toBe('closed')
    expect(states('[data-dv-name="slides"] > section')).toEqual(['active', 'inactive', 'inactive'])
    expect(states('.dot')).toEqual(['active', 'inactive', 'inactive'])
  })

  it('keeps clicked states when the same html arrives again', () => {
    const page = `<div data-dv-id="el_s0" data-dv-name="slides"><p data-dv-id="el_s1">1</p><p data-dv-id="el_s2">2</p></div><button id="nx" data-dv-id="el_s3" data-dv-action="next:slides">n</button>`
    document.body.innerHTML = `<div id="dv-root">${page}</div>`
    frameRuntime({ frameId, interactive: true }, morphChildren)
    click('#nx')
    expect(states('[data-dv-name="slides"] > p')).toEqual(['inactive', 'active'])
    fromApp({ type: 'set-html', html: page })
    expect(states('[data-dv-name="slides"] > p')).toEqual(['inactive', 'active'])
    // html that sets a state itself still wins
    fromApp({
      type: 'set-html',
      html: page
        .replace('<p data-dv-id="el_s1">', '<p data-dv-id="el_s1" data-dv-state="active">')
        .replace('<p data-dv-id="el_s2">', '<p data-dv-id="el_s2" data-dv-state="inactive">'),
    })
    expect(states('[data-dv-name="slides"] > p')).toEqual(['active', 'inactive'])
  })

  it('keeps a starting state written in the html', () => {
    document.body.innerHTML = `<div id="dv-root"><div data-dv-name="tabs"><p data-dv-state="inactive">1</p><p data-dv-state="active">2</p></div><button data-dv-action="next:tabs">n</button><div data-dv-name="menu" data-dv-state="open"></div><button data-dv-action="toggle:menu">m</button></div>`
    frameRuntime({ frameId, interactive: true }, morphChildren)
    expect(states('[data-dv-name="tabs"] > p')).toEqual(['inactive', 'active'])
    expect(state('[data-dv-name="menu"]')).toBe('open')
  })

  it('toggles, shows and hides named targets', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    click('#menu-btn')
    expect(state('#menu')).toBe('open')
    expect($('#menu-btn').getAttribute('aria-expanded')).toBe('true')
    click('#menu-btn')
    expect(state('#menu')).toBe('closed')
    click('#open')
    click('#open')
    expect(state('#menu')).toBe('open')
    click('#close')
    expect(state('#menu')).toBe('closed')
  })

  it('steps a group with next and prev, wrapping round, and keeps the dots in step', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    click('#next')
    expect(states('[data-dv-name="slides"] > section')).toEqual(['inactive', 'active', 'inactive'])
    expect(states('.dot')).toEqual(['inactive', 'active', 'inactive'])
    click('#next')
    click('#next')
    expect(states('[data-dv-name="slides"] > section')).toEqual(['active', 'inactive', 'inactive'])
    click('#prev')
    expect(states('[data-dv-name="slides"] > section')).toEqual(['inactive', 'inactive', 'active'])
  })

  it('selects the item at the trigger’s position', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    ;(document.querySelectorAll('.dot')[1] as HTMLElement).click()
    expect(states('[data-dv-name="slides"] > section')).toEqual(['inactive', 'active', 'inactive'])
    expect(states('.dot')).toEqual(['inactive', 'active', 'inactive'])
  })

  it('ignores invalid actions and stops a # link from navigating', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
    $('#next').dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    const bad = new MouseEvent('click', { bubbles: true, cancelable: true })
    $('#bad').dispatchEvent(bad)
    expect(bad.defaultPrevented).toBe(false)
    expect(state('#menu')).toBe('closed')
  })

  it('posts activate on a press in prototype mode', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    $('#next').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(ofType('activate')).toHaveLength(1)
  })

  it('resets states from new html', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    click('#next')
    fromApp({ type: 'set-html', html: PAGE })
    expect(states('[data-dv-name="slides"] > section')).toEqual(['active', 'inactive', 'inactive'])
  })

  // Last: a select-mode runtime keeps listening and would swallow later clicks.
  it('selects elements instead of running actions in edit (select) mode', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    fromApp({ type: 'set-interactive', interactive: false })
    click('#next')
    expect(states('[data-dv-name="slides"] > section')).toEqual(['active', 'inactive', 'inactive'])
    expect(ofType('select')).toHaveLength(1)
  })
})
