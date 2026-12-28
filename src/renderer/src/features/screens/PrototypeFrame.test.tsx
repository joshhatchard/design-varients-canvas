import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_TOKENS } from '@shared/design-system/defaults'
import { PROTOTYPE_CSP } from '@shared/microflows/prototype'
import { getMicroflowTemplate } from '@shared/microflows/templates'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { Canvas } from '../canvas/Canvas'
import { useCanvas } from '../canvas/canvas-store'
import { createMicroflow } from '../canvas/edit-actions'
import { PrototypeFrame } from './PrototypeFrame'
import { buildPrototypeSrcDoc, prototypeBridge } from './prototype-srcdoc'
import { MAX_PROTOTYPE_HEIGHT, readPrototypeMessage } from './prototype-protocol'
import { clearContentHeights, getContentHeight } from './frame-heights'

afterEach(cleanup)

const html =
  '<main data-dv-id="el_main01" data-part="root"><button data-dv-id="el_btn001" onclick="steal()">Go</button><script>alert(1)</script></main>'
const script = 'document.querySelector(\'[data-part="root"]\').dataset.ready = "yes"'

describe('the prototype srcdoc', () => {
  const doc = buildPrototypeSrcDoc({
    frameId: 'scr_a:play',
    html,
    script: `${script}\n// "</script><script>alert(2)</script>" in a comment`,
    tokens: DEFAULT_TOKENS,
    viewportHeight: 360,
  })

  it('carries the strict CSP first thing in the head', () => {
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(doc)
    expect(csp?.[1]).toBe(PROTOTYPE_CSP)
    expect(doc.indexOf('Content-Security-Policy')).toBeLessThan(doc.indexOf('<script'))
    for (const rule of [
      "default-src 'none'",
      "connect-src 'none'",
      "form-action 'none'",
      "frame-src 'none'",
      "worker-src 'none'",
      "base-uri 'none'",
    ])
      expect(PROTOTYPE_CSP).toContain(rule)
  })

  it('keeps the html sanitised and the script apart from it', () => {
    const root = /<div id="dv-root">([\s\S]*?)<\/div>\n<script>/.exec(doc)![1]!
    expect(root).toContain('data-dv-id="el_btn001"')
    expect(root).toContain('data-part="root"')
    expect(root).not.toContain('steal()')
    expect(root).not.toContain('<script')
    // The prototype runs last, wrapped, and can't close its own element early.
    const scripts = [...doc.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!)
    const last = scripts.at(-1)!
    expect(last).toContain(script)
    expect(last).toMatch(/^try \{/)
    expect(last).toContain('window.__dvReport(error)')
    expect(last).not.toMatch(/<\/script/i)
    expect(scripts).toHaveLength(3) // Tailwind, the bridge, the prototype
  })

  it('looks like the screen frame: Tailwind, the token theme and fonts', () => {
    expect(doc).toContain('id="dv-theme"')
    expect(doc).toContain('fonts.googleapis.com')
    expect(doc).toContain('"viewportHeight":360')
  })

  it('has no prototype script element without a script', () => {
    const plain = buildPrototypeSrcDoc({ frameId: 'f', html, tokens: DEFAULT_TOKENS })
    expect([...plain.matchAll(/<script>/g)]).toHaveLength(2)
  })
})

describe('messages from a prototype', () => {
  const ok = { source: 'dv-proto', frameId: 'f' }

  it('accept only the allow-list, rebuilt field by field', () => {
    expect(readPrototypeMessage({ ...ok, type: 'activate', extra: '<b>' }, 'f')).toEqual({
      source: 'dv-frame',
      frameId: 'f',
      type: 'activate',
    })
    const wheel = readPrototypeMessage(
      { ...ok, type: 'wheel', deltaX: 1e9, deltaY: -3, clientX: 4, clientY: 5, ctrlKey: 'yes' },
      'f',
    )
    expect(wheel).toMatchObject({ deltaX: 2000, deltaY: -3, ctrlKey: false })
    expect(readPrototypeMessage({ ...ok, type: 'ready', contentHeight: 1e9 }, 'f')).toMatchObject({
      contentHeight: MAX_PROTOTYPE_HEIGHT,
    })
    expect(
      readPrototypeMessage({ ...ok, type: 'error', message: 'x'.repeat(900) }, 'f'),
    ).toMatchObject({ message: 'x'.repeat(300) })
  })

  it('drop forged edits, selections and anything unknown', () => {
    for (const type of [
      'text-edit',
      'select',
      'dblclick',
      'snapshot',
      'boxes',
      'set-html',
      'hover',
    ])
      expect(
        readPrototypeMessage(
          { ...ok, type, elementId: 'el_btn001', html: '<img src=x onerror=alert(1)>' },
          'f',
        ),
      ).toBeNull()
    // Wrong source or frame, or not an object.
    expect(readPrototypeMessage({ ...ok, source: 'dv-frame', type: 'activate' }, 'f')).toBeNull()
    expect(readPrototypeMessage({ ...ok, type: 'activate' }, 'other')).toBeNull()
    expect(readPrototypeMessage('activate', 'f')).toBeNull()
    expect(readPrototypeMessage({ ...ok, type: 'wheel', deltaX: 'a' }, 'f')).toBeNull()
  })

  it('pass on Escape and Cmd/Ctrl chords only, never plain keys or Delete', () => {
    const key = (k: Record<string, unknown>) =>
      readPrototypeMessage({ ...ok, type: 'keydown', code: 'KeyZ', ...k }, 'f')
    expect(key({ key: 'Escape', code: 'Escape' })).toMatchObject({ key: 'Escape' })
    expect(key({ key: 'z', metaKey: true })).toMatchObject({ key: 'z', metaKey: true })
    expect(key({ key: 'Backspace' })).toBeNull()
    expect(key({ key: 'Delete', metaKey: true })).toBeNull()
    expect(key({ key: 'v' })).toBeNull()
  })
})

function post(iframe: HTMLIFrameElement | Window | null, data: Record<string, unknown>) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        source: (iframe instanceof HTMLIFrameElement ? iframe.contentWindow : iframe) as Window,
      }),
    )
  })
}

describe('PrototypeFrame', () => {
  beforeEach(() => clearContentHeights())

  it('is sandboxed with scripts only', () => {
    const { container } = render(
      <PrototypeFrame
        frameId="f"
        html={html}
        script={script}
        tokens={DEFAULT_TOKENS}
        width={480}
        height={360}
      />,
    )
    const iframe = container.querySelector('iframe')!
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
    expect(iframe.getAttribute('srcdoc')).toContain(script)
    expect(iframe.getAttribute('srcdoc')).toContain('data-part="root"')
  })

  it('listens only to its own window and only to the allow-list', () => {
    const onMessage = vi.fn()
    const { container } = render(
      <PrototypeFrame
        frameId="f"
        html={html}
        script={script}
        tokens={DEFAULT_TOKENS}
        width={480}
        height={360}
        measureKey="var_a@480"
        onMessage={onMessage}
      />,
    )
    const iframe = container.querySelector('iframe')!
    // Another window: ignored.
    post(window, { source: 'dv-proto', frameId: 'f', type: 'activate' })
    expect(onMessage).not.toHaveBeenCalled()
    // A forged edit from the prototype itself: ignored.
    post(iframe, {
      source: 'dv-proto',
      frameId: 'f',
      type: 'text-edit',
      elementId: 'el_btn001',
      html: 'x',
    })
    post(iframe, {
      source: 'dv-frame',
      frameId: 'f',
      type: 'text-edit',
      elementId: 'el_btn001',
      html: 'x',
    })
    expect(onMessage).not.toHaveBeenCalled()
    // Allowed: passed on, height recorded.
    post(iframe, { source: 'dv-proto', frameId: 'f', type: 'activate' })
    post(iframe, { source: 'dv-proto', frameId: 'f', type: 'resize', contentHeight: 400 })
    expect(onMessage.mock.calls.map((c) => c[0].type)).toEqual(['activate', 'resize'])
    expect(getContentHeight('var_a@480')).toBe(400)
  })

  it('takes a paste only while the frame has focus', () => {
    const onMessage = vi.fn()
    const { container } = render(
      <PrototypeFrame
        frameId="f"
        html={html}
        script={script}
        tokens={DEFAULT_TOKENS}
        width={480}
        height={360}
        onMessage={onMessage}
      />,
    )
    const iframe = container.querySelector('iframe')!
    const message = { source: 'dv-proto', frameId: 'f', type: 'paste', image: null }
    post(iframe, message)
    expect(onMessage).not.toHaveBeenCalled()
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(iframe)
    post(iframe, message)
    expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'paste' }))
    vi.restoreAllMocks()
  })

  it('passes on a pasted image as a Blob and nothing else', () => {
    const read = (image: unknown) =>
      readPrototypeMessage({ source: 'dv-proto', frameId: 'f', type: 'paste', image }, 'f')
    const image = new Blob(['x'], { type: 'image/png' })
    expect(read(image)).toMatchObject({ type: 'paste', image })
    expect(read('data:image/png;base64,AAAA')).toMatchObject({ image: null })
  })

  it('forwards a paste from inside the prototype, except into its fields', () => {
    document.body.innerHTML = '<div id="dv-root"><input></div>'
    const posted: Record<string, unknown>[] = []
    vi.spyOn(window, 'postMessage').mockImplementation((m: unknown) => {
      posted.push(m as Record<string, unknown>)
    })
    prototypeBridge({ frameId: 'f', viewportHeight: null })
    const image = new File(['x'], 'a.png', { type: 'image/png' })
    const paste = (target: Element) => {
      const event = new Event('paste', { bubbles: true })
      Object.defineProperty(event, 'clipboardData', { value: { files: [image] } })
      target.dispatchEvent(event)
    }
    paste(document.querySelector('input')!)
    paste(document.body)
    expect(posted.filter((m) => m.type === 'paste')).toEqual([
      { source: 'dv-proto', frameId: 'f', type: 'paste', image },
    ])
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('shows a small note when the script fails', () => {
    const { container } = render(
      <PrototypeFrame
        frameId="f"
        html={html}
        script={script}
        tokens={DEFAULT_TOKENS}
        width={480}
        height={360}
        zoom={1}
      />,
    )
    expect(screen.queryByTestId('prototype-error')).toBeNull()
    post(container.querySelector('iframe'), {
      source: 'dv-proto',
      frameId: 'f',
      type: 'error',
      message: 'track is null',
    })
    expect(screen.getByTestId('prototype-error')).toHaveTextContent('Prototype error')
    expect(screen.getByTestId('prototype-error')).toHaveTextContent('track is null')
  })
})

describe('a playing microflow on the canvas', () => {
  beforeEach(() => {
    useProject.getState().close()
    useUI.setState({ selectedScreenIds: [], selectedElement: null, tool: 'move' })
    useCanvas.setState({ flowEditIds: [], flowPickerOpen: false, editingText: null })
    useProject.getState().newProject('Flows')
    useProject.getState().setViewport({ x: 0, y: 0, zoom: 1 })
  })

  it('never applies an edit its prototype posts, but a press selects the frame', () => {
    const id = createMicroflow('variants-picker')!
    useUI.getState().selectScreens([])
    render(<Canvas />)
    const iframe = document.querySelector<HTMLIFrameElement>('iframe[data-prototype]')!
    const before = useProject.getState().project!.screens[0]!.variants.length
    const elementId = /data-dv-id="(el_[0-9a-z]+)"/.exec(
      useProject.getState().project!.screens[0]!.variants[0]!.html,
    )![1]
    for (const source of ['dv-frame', 'dv-proto'])
      post(iframe, {
        source,
        frameId: `${id}:canvas`,
        type: 'text-edit',
        elementId,
        html: '<img src=x onerror=alert(1)>',
      })
    post(iframe, {
      source: 'dv-frame',
      frameId: `${id}:canvas`,
      type: 'select',
      elementId,
      rect: null,
      shift: false,
    })
    expect(useProject.getState().project!.screens[0]!.variants).toHaveLength(before)
    expect(useUI.getState().selectedElement).toBeNull()
    post(iframe, { source: 'dv-proto', frameId: `${id}:canvas`, type: 'activate' })
    expect(useUI.getState().selectedScreenIds).toEqual([id])
    expect(getMicroflowTemplate('variants-picker')!.script).toBe(
      useProject.getState().project!.screens[0]!.variants[0]!.script,
    )
  })
})
