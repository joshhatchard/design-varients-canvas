import type { FrameToApp } from '../screens/protocol'

type KeyMsg = Extract<FrameToApp, { type: 'keydown' }>

/**
 * Replays a key pressed inside the main screen frame as a keydown on the app
 * window, so global shortcuts and window listeners (variant keys included) see
 * it. Space is skipped: the frame forwards no keyup, so a replayed Space
 * would leave the canvas stuck in hand mode.
 * Same idea as features/variants/forwardKey.ts (#19); fold into one helper
 * once both are on main.
 */
export function replayFrameKey(m: KeyMsg): void {
  if (m.code === 'Space' || m.key === ' ') return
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
