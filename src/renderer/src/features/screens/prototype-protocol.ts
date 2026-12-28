import type { FrameToApp } from './protocol'

/**
 * Messages from a microflow prototype frame (prototype-srcdoc.ts).
 *
 * The prototype runs model-written JavaScript in the same document as the
 * bridge, so NOTHING it posts can be trusted: any script can forge any
 * message. The app therefore listens only to the frame's own window (checked
 * by the caller with `event.source`) and only to a tiny allow-list, rebuilt
 * field by field here with types checked and numbers clamped:
 *
 * - `ready` / `resize`: content height (clamped; the canvas caps it again);
 * - `activate`: a press inside, so the app can select the frame;
 * - `wheel`: wheel or pinch to pan and zoom the canvas;
 * - `keydown`: Escape and Cmd/Ctrl chords for canvas shortcuts (never plain
 *   keys, Backspace or Delete, so a prototype can't delete or type for you);
 * - `paste`: a clipboard image for the canvas, only taken while the frame has focus;
 * - `error`: a short message for the "Prototype error" note.
 *
 * Everything else (select, text-edit, snapshot, boxes...) is dropped, so a
 * prototype can never edit the html, change the selection or inject markup.
 */
export type PrototypeMessage =
  | Extract<FrameToApp, { type: 'ready' | 'resize' | 'activate' | 'wheel' | 'keydown' | 'paste' }>
  | { source: 'dv-frame'; frameId: string; type: 'error'; message: string }

export const PROTOTYPE_SOURCE = 'dv-proto'

/** Tallest content height a prototype may report (CSS px). */
export const MAX_PROTOTYPE_HEIGHT = 4000
const MAX_DELTA = 2000
const MAX_COORD = 100_000

const num = (v: unknown, limit: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(-limit, Math.min(limit, v)) : null
const bool = (v: unknown): boolean => v === true

/** A short printable key name: "Escape", "z", "=", "0". */
const KEY = /^(?:Escape|[\x21-\x7e])$/
const CODE = /^[A-Za-z0-9]{1,24}$/

/**
 * Validate one message from a prototype frame. Returns a fresh, well-formed
 * message (in the screen frames' FrameToApp shape, so the same handlers work)
 * or null when it isn't on the allow-list.
 */
export function readPrototypeMessage(data: unknown, frameId: string): PrototypeMessage | null {
  if (typeof data !== 'object' || data === null) return null
  const d = data as Record<string, unknown>
  if (d.source !== PROTOTYPE_SOURCE || d.frameId !== frameId) return null
  const base = { source: 'dv-frame' as const, frameId }
  switch (d.type) {
    case 'ready':
    case 'resize': {
      const h = num(d.contentHeight, MAX_PROTOTYPE_HEIGHT)
      return h === null || h <= 0 ? null : { ...base, type: d.type, contentHeight: h }
    }
    case 'activate':
      return { ...base, type: 'activate' }
    case 'paste':
      return { ...base, type: 'paste', image: d.image instanceof Blob ? d.image : null }
    case 'wheel': {
      const deltaX = num(d.deltaX, MAX_DELTA)
      const deltaY = num(d.deltaY, MAX_DELTA)
      const clientX = num(d.clientX, MAX_COORD)
      const clientY = num(d.clientY, MAX_COORD)
      if (deltaX === null || deltaY === null || clientX === null || clientY === null) return null
      return {
        ...base,
        type: 'wheel',
        deltaX,
        deltaY,
        clientX,
        clientY,
        ctrlKey: bool(d.ctrlKey),
        metaKey: bool(d.metaKey),
      }
    }
    case 'keydown': {
      const key = typeof d.key === 'string' ? d.key : ''
      const code = typeof d.code === 'string' ? d.code : ''
      const metaKey = bool(d.metaKey)
      const ctrlKey = bool(d.ctrlKey)
      if (!KEY.test(key) || (code && !CODE.test(code))) return null
      // Only Escape, or a chord with Cmd/Ctrl: never a plain key a prototype could fake.
      if (key !== 'Escape' && !metaKey && !ctrlKey) return null
      return {
        ...base,
        type: 'keydown',
        key,
        code,
        metaKey,
        ctrlKey,
        shiftKey: bool(d.shiftKey),
        altKey: bool(d.altKey),
        repeat: bool(d.repeat),
      }
    }
    case 'error': {
      const message = typeof d.message === 'string' ? d.message : 'Unknown error'
      return { ...base, type: 'error', message: message.replace(/\s+/g, ' ').slice(0, 300) }
    }
    default:
      return null
  }
}
