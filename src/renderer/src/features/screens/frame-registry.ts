import type { ElementId, ScreenId } from '@shared/types'
import type { AppToFrame } from './protocol'

/**
 * Live screen frames by frame id, so code outside a ScreenFrame (the layers
 * panel, shortcuts) can message a frame without holding a ref to it.
 * ScreenFrame registers itself once its iframe reports ready.
 */
type Sender = (m: AppToFrame) => void
const frames = new Map<string, Sender>()

export function registerFrame(frameId: string, send: Sender): () => void {
  frames.set(frameId, send)
  return () => {
    if (frames.get(frameId) === send) frames.delete(frameId)
  }
}

/** Frame ids currently mounted and ready for a screen (frame ids start with `${screenId}:`). */
export function framesForScreen(screenId: ScreenId): string[] {
  return [...frames.keys()].filter((id) => id === screenId || id.startsWith(`${screenId}:`))
}

/** Send any message to one frame. Returns false if that frame isn't mounted and ready. */
export function sendToFrame(frameId: string, m: AppToFrame): boolean {
  const send = frames.get(frameId)
  if (!send) return false
  send(m)
  return true
}

export interface ScrollOptions {
  /** Where the element should end up: 'nearest' (default, no move if visible) or 'center'. */
  block?: 'nearest' | 'center' | 'start'
  smooth?: boolean
}

/** Scroll one frame to an element. Returns false if that frame isn't mounted and ready. */
export function scrollFrameTo(
  frameId: string,
  elementId: ElementId,
  opts: ScrollOptions = {},
): boolean {
  const send = frames.get(frameId)
  if (!send) return false
  send({ target: 'dv-frame', type: 'scroll-to', elementId, ...opts })
  return true
}

/**
 * Scroll every mounted frame of a screen (its current variant and any open
 * variants) to an element. Frames that don't contain the element ignore it.
 * Returns how many frames were messaged.
 */
export function scrollScreenTo(
  screenId: ScreenId,
  elementId: ElementId,
  opts: ScrollOptions = {},
): number {
  const ids = framesForScreen(screenId)
  ids.forEach((id) => scrollFrameTo(id, elementId, opts))
  return ids.length
}
