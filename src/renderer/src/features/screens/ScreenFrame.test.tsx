import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_TOKENS } from '@shared/design-system/defaults'
import { ScreenFrame } from './ScreenFrame'
import { getSnapshot } from './snapshot-cache'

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
})
