import type { FrameToApp } from '../screens/protocol'

type KeyMsg = Extract<FrameToApp, { type: 'keydown' }>

/**
 * Replays a key pressed inside a screen iframe as a keydown on the app window,
 * so the variant keys and the global shortcuts work while a frame has focus.
 */
export function forwardFrameKey(m: KeyMsg): void {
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
