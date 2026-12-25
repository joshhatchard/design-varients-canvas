import type { FrameToApp } from './protocol'

/**
 * Re-dispatch a right-click from inside the frame as a native `contextmenu`
 * event on the iframe element, at app (client) coordinates: the iframe may be
 * scaled by the canvas zoom, so frame coordinates are multiplied by that scale.
 * It bubbles, so canvas `onContextMenu` handlers see it like any other.
 */
export function replayContextMenu(
  iframe: HTMLIFrameElement,
  m: Extract<FrameToApp, { type: 'contextmenu' }>,
): void {
  const r = iframe.getBoundingClientRect()
  const scale = iframe.offsetWidth ? r.width / iframe.offsetWidth : 1
  iframe.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      button: 2,
      buttons: 2,
      clientX: r.left + m.clientX * scale,
      clientY: r.top + m.clientY * scale,
      shiftKey: m.shiftKey,
      metaKey: m.metaKey,
      ctrlKey: m.ctrlKey,
      altKey: m.altKey,
    }),
  )
}
