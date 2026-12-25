import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frameRuntime } from './frame-runtime'
import { morphChildren } from './morph'
import { runtimeScript } from './srcdoc'

type Posted = Record<string, unknown> & { type: string; frameId: string }

let n = 0
let frameId = ''
let posted: Posted[] = []
const tick = () => new Promise((r) => setTimeout(r, 40))
const fromApp = (data: Record<string, unknown>) =>
  window.dispatchEvent(new MessageEvent('message', { data: { target: 'dv-frame', ...data } }))
const ofType = (t: string) => posted.filter((m) => m.frameId === frameId && m.type === t)

beforeEach(() => {
  frameId = `scr_test:var_${n++}`
  posted = []
  document.body.innerHTML =
    '<div id="dv-root"><main data-dv-id="el_main01"><button data-dv-id="el_btn001">Go</button><p>plain</p></main></div>'
  vi.spyOn(window, 'postMessage').mockImplementation((m: unknown) => {
    posted.push(m as Posted)
  })
})
afterEach(() => vi.restoreAllMocks())

describe('frame runtime', () => {
  it('reports ready and selection in select mode', async () => {
    frameRuntime({ frameId, interactive: false }, morphChildren)
    window.dispatchEvent(new Event('load'))
    expect(ofType('ready')).toHaveLength(1)
    expect(document.documentElement.classList.contains('dv-select')).toBe(true)

    const btn = document.querySelector('button')!
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
    expect(ofType('select').at(-1)).toMatchObject({ elementId: 'el_btn001', shift: true })

    // Clicking an element without its own id selects the nearest ancestor with one.
    document.querySelector('p')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(ofType('select').at(-1)).toMatchObject({ elementId: 'el_main01' })
  })

  it('reports hover and boxes for hovered and tracked elements', async () => {
    frameRuntime({ frameId, interactive: false }, morphChildren)
    document.querySelector('button')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
    expect(ofType('hover').at(-1)).toMatchObject({ elementId: 'el_btn001' })
    const boxes = ofType('boxes').at(-1)!
    expect(boxes.hoverId).toBe('el_btn001')
    expect((boxes.boxes as Record<string, { tag: string }>).el_btn001!.tag).toBe('button')

    fromApp({ type: 'track', elementIds: ['el_main01', 'el_missing'] })
    const tracked = ofType('boxes').at(-1)!.boxes as Record<string, unknown>
    expect(tracked).toHaveProperty('el_main01')
    expect(tracked.el_missing).toBeNull()
  })

  it('ignores pointer events in prototype mode and forwards only app keys', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    document.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(ofType('select')).toHaveLength(0)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true }))
    expect(ofType('keydown').map((m) => m.key)).toEqual(['z'])

    fromApp({ type: 'set-interactive', interactive: false })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    expect(ofType('keydown').at(-1)).toMatchObject({ key: 'Delete' })
  })

  it('applies html updates in place', async () => {
    frameRuntime({ frameId, interactive: false }, morphChildren)
    const btn = document.querySelector('button')
    fromApp({
      type: 'set-html',
      html: '<main data-dv-id="el_main01"><button data-dv-id="el_btn001">Start</button><p>plain</p><footer>f</footer></main>',
    })
    expect(document.querySelector('button')).toBe(btn)
    expect(btn!.textContent).toBe('Start')
    expect(document.querySelector('footer')).not.toBeNull()
    await tick()
    expect(ofType('resize').length).toBeGreaterThan(0)
  })

  it('injects as a self-contained script', () => {
    // Runs the exact string the srcdoc embeds, with no access to this module.
    new Function(runtimeScript(frameId, false))()
    window.dispatchEvent(new Event('load'))
    expect(ofType('ready')).toHaveLength(1)
    fromApp({ type: 'highlight', elementId: 'el_btn001' })
    expect(ofType('boxes').at(-1)!.boxes).toHaveProperty('el_btn001')
  })
})

describe('frame runtime snapshots', () => {
  it('captures the DOM and compiled CSS, not the raw theme source', () => {
    const theme = document.createElement('style')
    theme.id = 'dv-theme'
    theme.type = 'text/tailwindcss'
    theme.textContent = '@theme { --color-primary: red; }'
    const compiled = document.createElement('style')
    compiled.textContent = '.bg-primary{background:var(--color-primary)}'
    document.head.append(theme, compiled)
    try {
      frameRuntime({ frameId, interactive: false }, morphChildren)
      fromApp({ type: 'request-snapshot' })
      const snap = ofType('snapshot').at(-1)!
      expect(snap.html).toContain('data-dv-id="el_btn001"')
      expect(snap.css).toContain('.bg-primary')
      expect(snap.css).not.toContain('@theme')
    } finally {
      theme.remove()
      compiled.remove()
    }
  })

  it('takes a snapshot on its own once new html settles', async () => {
    vi.useFakeTimers()
    try {
      frameRuntime({ frameId, interactive: false }, morphChildren)
      fromApp({ type: 'set-html', html: '<main data-dv-id="el_main01">New</main>' })
      expect(ofType('snapshot')).toHaveLength(0)
      vi.advanceTimersByTime(700)
      expect(ofType('snapshot').at(-1)!.html).toContain('New')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('frame runtime scrolling', () => {
  it('scrolls an element into view on scroll-to', () => {
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    frameRuntime({ frameId, interactive: false }, morphChildren)
    fromApp({ type: 'scroll-to', elementId: 'el_btn001', block: 'center' })
    expect(spy).toHaveBeenCalledWith({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    fromApp({ type: 'scroll-to', elementId: 'el_btn001', smooth: false })
    expect(spy).toHaveBeenLastCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
    // Earlier tests' runtimes share this window, so compare counts rather than totals.
    const before = spy.mock.calls.length
    fromApp({ type: 'scroll-to', elementId: 'el_nothere' })
    expect(spy.mock.calls.length).toBe(before)
  })
})

describe('frame runtime right-click', () => {
  it('posts contextmenu with the element in select mode and blocks the browser menu', () => {
    frameRuntime({ frameId, interactive: false }, morphChildren)
    const ev = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 12,
      clientY: 34,
    })
    document.querySelector('button')!.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(ofType('contextmenu').at(-1)).toMatchObject({
      elementId: 'el_btn001',
      clientX: 12,
      clientY: 34,
    })
  })

  it('leaves right-clicks to the page in prototype mode', () => {
    frameRuntime({ frameId, interactive: true }, morphChildren)
    document
      .querySelector('button')!
      .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
    expect(ofType('contextmenu')).toHaveLength(0)
  })

  it('pins vh units in the compiled CSS to the device viewport', async () => {
    const tw = document.createElement('style')
    document.head.appendChild(tw)
    frameRuntime({ frameId, interactive: false, viewportHeight: 1024 }, morphChildren)
    expect(document.getElementById('dv-vh')!.textContent).toBe(':root{--dv-vh:10.24px}')
    // Tailwind writes its output after a DOM change; the runtime rewrites it.
    tw.textContent = '.min-h-screen{min-height:100vh}.h-dvh{height:100dvh}.x{width:50vw}'
    await tick()
    expect(tw.textContent).toBe(
      '.min-h-screen{min-height:calc(100 * var(--dv-vh))}.h-dvh{height:calc(100 * var(--dv-vh))}.x{width:50vw}',
    )
    fromApp({ type: 'set-viewport-height', height: null })
    expect(document.getElementById('dv-vh')!.textContent).toBe(':root{--dv-vh:1vh}')
    tw.remove()
  })

  it('measures the page itself, not the iframe', () => {
    const root = document.getElementById('dv-root')!
    Object.defineProperty(root, 'scrollHeight', { value: 2400.4, configurable: true })
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      value: 5000,
      configurable: true,
    })
    frameRuntime({ frameId, interactive: false }, morphChildren)
    window.dispatchEvent(new Event('load'))
    expect(ofType('ready').at(-1)!.contentHeight).toBe(2401)
    delete (document.documentElement as unknown as Record<string, unknown>).scrollHeight
  })
})
