import { describe, expect, it, vi } from 'vitest'
import { replayContextMenu } from './frame-events'

describe('replayContextMenu', () => {
  it('re-dispatches at app coordinates, scaled by the canvas zoom', () => {
    const iframe = document.createElement('iframe')
    document.body.appendChild(iframe)
    vi.spyOn(iframe, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 50,
      width: 195,
      height: 422,
    } as DOMRect)
    Object.defineProperty(iframe, 'offsetWidth', { value: 390 })
    const seen = vi.fn()
    document.body.addEventListener('contextmenu', (e) => seen(e))

    replayContextMenu(iframe, {
      source: 'dv-frame',
      frameId: 'f',
      type: 'contextmenu',
      elementId: 'el_btn001',
      rect: null,
      clientX: 20,
      clientY: 40,
      shiftKey: true,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
    })
    const e = seen.mock.calls[0]![0] as MouseEvent
    expect(e.clientX).toBe(110)
    expect(e.clientY).toBe(70)
    expect(e.button).toBe(2)
    expect(e.shiftKey).toBe(true)
    expect(e.target).toBe(iframe)
    iframe.remove()
  })
})
