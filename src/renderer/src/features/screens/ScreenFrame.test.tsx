import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_TOKENS } from '@shared/design-system/defaults'
import { ScreenFrame } from './ScreenFrame'
import { getSnapshot } from './snapshot-cache'
import { scrollScreenTo } from './frame-registry'
import { clearContentHeights, getContentHeight } from './frame-heights'

afterEach(cleanup)

const html =
  '<main data-dv-id="el_main01"><button data-dv-id="el_btn001" onclick="steal()">Go</button></main>'

function frameMessage(iframe: HTMLIFrameElement, data: Record<string, unknown>) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'dv-frame', frameId: 'scr_a:var_a', ...data },
        source: iframe.contentWindow,
      }),
    )
  })
}

describe('ScreenFrame', () => {
  it('renders a sandboxed iframe with sanitised html', () => {
    const { container } = render(
      <ScreenFrame
        frameId="scr_a:var_a"
        html={html}
        tokens={DEFAULT_TOKENS}
        width={390}
        height={844}
      />,
    )
    const iframe = container.querySelector('iframe')!
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
    const doc = iframe.getAttribute('srcdoc')!
    expect(doc).toContain('data-dv-id="el_btn001"')
    expect(doc).not.toContain('steal()')
  })

  it('draws outlines from the boxes the frame reports and passes messages on', () => {
    const onMessage = vi.fn()
    const { container } = render(
      <ScreenFrame
        frameId="scr_a:var_a"
        html={html}
        tokens={DEFAULT_TOKENS}
        width={390}
        height={844}
        highlightId="el_btn001"
        zoom={1}
        onMessage={onMessage}
      />,
    )
    const iframe = container.querySelector('iframe')!
    frameMessage(iframe, {
      type: 'boxes',
      hoverId: 'el_main01',
      boxes: {
        el_btn001: { x: 4, y: 30, width: 80, height: 24, tag: 'button' },
        el_main01: { x: 0, y: 0, width: 390, height: 200, tag: 'main' },
      },
    })
    expect(screen.getByTestId('dv-selection-box')).toHaveTextContent('button')
    expect(screen.getByTestId('dv-hover-box')).toBeInTheDocument()
    expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'boxes' }))
  })

  it('ignores messages for other frames and hides outlines in prototype mode', () => {
    const { container } = render(
      <ScreenFrame
        frameId="scr_a:var_a"
        html={html}
        tokens={DEFAULT_TOKENS}
        width={390}
        height={844}
        highlightId="el_btn001"
        interactive
        streaming
      />,
    )
    const iframe = container.querySelector('iframe')!
    frameMessage(iframe, {
      type: 'boxes',
      hoverId: null,
      boxes: { el_btn001: { x: 0, y: 0, width: 1, height: 1, tag: 'button' } },
    })
    expect(screen.queryByTestId('dv-overlay')).toBeNull()
    expect(screen.getByTestId('dv-streaming')).toBeInTheDocument()
  })

  it('keeps the latest snapshot the frame sends', () => {
    const { container } = render(
      <ScreenFrame
        frameId="scr_snap:var_a"
        html={html}
        tokens={DEFAULT_TOKENS}
        width={390}
        height={844}
      />,
    )
    const iframe = container.querySelector('iframe')!
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            source: 'dv-frame',
            frameId: 'scr_snap:var_a',
            type: 'snapshot',
            html: '<p onclick="x()">hi</p>',
            css: '.a{b:c}',
            fontsUrl: null,
            viewportWidth: 390,
            viewportHeight: 844,
            scrollY: 0,
            contentHeight: 900,
          },
          source: iframe.contentWindow,
        }),
      )
    })
    expect(getSnapshot('scr_snap:var_a')).toMatchObject({ html: '<p>hi</p>', width: 390 })
  })

  it('scrolls to the selection and registers itself once ready', () => {
    const props = {
      frameId: 'scr_a:var_a',
      html,
      tokens: DEFAULT_TOKENS,
      width: 390,
      height: 844,
    }
    const { container, rerender } = render(<ScreenFrame {...props} />)
    const iframe = container.querySelector('iframe')!
    const post = vi.spyOn(iframe.contentWindow!, 'postMessage').mockImplementation(() => {})
    expect(scrollScreenTo('scr_a', 'el_btn001')).toBe(0) // not ready yet
    frameMessage(iframe, { type: 'ready', contentHeight: 800 })

    rerender(<ScreenFrame {...props} highlightId="el_btn001" />)
    expect(post).toHaveBeenCalledWith(
      { target: 'dv-frame', type: 'scroll-to', elementId: 'el_btn001' },
      '*',
    )
    expect(scrollScreenTo('scr_a', 'el_main01', { block: 'center' })).toBe(1)
    expect(post).toHaveBeenLastCalledWith(
      { target: 'dv-frame', type: 'scroll-to', elementId: 'el_main01', block: 'center' },
      '*',
    )
    cleanup()
    expect(scrollScreenTo('scr_a', 'el_main01')).toBe(0)
  })

  it('records the page height, pins vh and opens at an element when asked', () => {
    clearContentHeights()
    const props = {
      frameId: 'scr_a:var_a',
      html,
      tokens: DEFAULT_TOKENS,
      width: 1440,
      height: 2000,
      viewportHeight: 1024,
      measureKey: 'var_a@1440',
      scrollToId: 'el_btn001' as const,
    }
    const { container } = render(<ScreenFrame {...props} />)
    const iframe = container.querySelector('iframe')!
    expect(iframe.getAttribute('srcdoc')).toContain('"viewportHeight":1024')
    expect(iframe.style.height).toBe('2000px')
    const post = vi.spyOn(iframe.contentWindow!, 'postMessage').mockImplementation(() => {})
    frameMessage(iframe, { type: 'ready', contentHeight: 3100 })
    expect(getContentHeight('var_a@1440')).toBe(3100)
    expect(post).toHaveBeenCalledWith(
      { target: 'dv-frame', type: 'set-viewport-height', height: 1024 },
      '*',
    )
    expect(post).toHaveBeenCalledWith(
      {
        target: 'dv-frame',
        type: 'scroll-to',
        elementId: 'el_btn001',
        block: 'start',
        smooth: false,
      },
      '*',
    )
    frameMessage(iframe, { type: 'resize', contentHeight: 2900 })
    expect(getContentHeight('var_a@1440')).toBe(2900)
  })

  it('passes wheel points on in app coordinates, so zoom stays about the pointer', () => {
    const onMessage = vi.fn()
    const { container } = render(
      <ScreenFrame
        frameId="scr_a:var_a"
        html={html}
        tokens={DEFAULT_TOKENS}
        width={1440}
        height={1024}
        onMessage={onMessage}
      />,
    )
    const iframe = container.querySelector('iframe')!
    // Drawn at 25% zoom, its corner at (300, 200) in the app.
    Object.defineProperty(iframe, 'offsetWidth', { value: 1440, configurable: true })
    iframe.getBoundingClientRect = () =>
      ({ left: 300, top: 200, width: 360, height: 256 }) as DOMRect
    frameMessage(iframe, {
      type: 'wheel',
      deltaX: 0,
      deltaY: -4,
      ctrlKey: true,
      metaKey: false,
      clientX: 800,
      clientY: 400,
    })
    expect(onMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'wheel', clientX: 500, clientY: 300, ctrlKey: true }),
    )
  })
})
