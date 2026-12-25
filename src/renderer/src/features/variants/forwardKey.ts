import type { FrameToApp } from '../screens/protocol'

type KeyMsg = Extract<FrameToApp, { type: 'keydown' }>

/**
 * Replays a key pressed inside a variant frame as a keydown on the app window,
 * so the variant keys and the global shortcuts work while a frame has focus.
 *
 * Space is not replayed: the frame forwards no keyup, so a replayed Space
 * would leave the canvas in hand mode until Space is pressed again outside
 * the frame. Instead, focus moves out of the frame, so holding Space again
 * (and every later key) reaches the app directly, keyup included.
 * Same rule as canvas/frame-keys.ts.
 */
export function forwardFrameKey(m: KeyMsg): void {
  if (m.code === 'Space' || m.key === ' ') {
    releaseFrameFocus()
    return
  }
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: m.key,
      code: m.code,
      metaKey: m.metaKey,
      ctrlKey: m.ctrlKey,
      shiftKey: m.shiftKey,
      altKey: m.altKey,
      repeat: m.repeat,
      bubbles: true,
      cancelable: true,
    }),
  )
}

/** If an iframe has focus, hand focus back to the app document. */
export function releaseFrameFocus(): void {
  const active = document.activeElement
  if (active instanceof HTMLIFrameElement) active.blur()
}
