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
  const p = toAppPoint(iframe, m.clientX, m.clientY)
  iframe.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      button: 2,
      buttons: 2,
      clientX: p.x,
      clientY: p.y,
      shiftKey: m.shiftKey,
      metaKey: m.metaKey,
      ctrlKey: m.ctrlKey,
      altKey: m.altKey,
    }),
  )
}

/**
 * A point in the frame's own viewport (CSS px, before canvas zoom) as app
 * client coordinates: the iframe's on-screen corner plus the point scaled by
 * however much the canvas (or a thumbnail) scales the iframe.
 */
export function toAppPoint(
  iframe: HTMLIFrameElement,
  x: number,
  y: number,
): { x: number; y: number } {
  const r = iframe.getBoundingClientRect()
  const scale = iframe.offsetWidth ? r.width / iframe.offsetWidth : 1
  return { x: r.left + x * scale, y: r.top + y * scale }
}
