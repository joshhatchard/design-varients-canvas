import type { MovePlace } from '@shared/html/edit'
import type { ElementId } from '@shared/types'

/**
 * postMessage protocol between a screen iframe and the app.
 * The iframe is sandboxed (allow-scripts, no same-origin), so this is the only channel.
 */
export interface ElementRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * An element's box in the frame's own viewport (CSS px, before canvas zoom),
 * plus its tag name for the selection label. Used to draw outlines over the
 * iframe. Unlike `ElementRect` in hover/select messages, these are viewport
 * coordinates: they already account for the frame's scroll position.
 */
export interface ElementBox extends ElementRect {
  tag: string
}

/** iframe → app */
export type FrameToApp =
  | { source: 'dv-frame'; frameId: string; type: 'ready'; contentHeight: number }
  | {
      source: 'dv-frame'
      frameId: string
      type: 'hover'
      elementId: ElementId | null
      rect: ElementRect | null
    }
  | {
      source: 'dv-frame'
      frameId: string
      type: 'select'
      elementId: ElementId | null
      rect: ElementRect | null
      shift: boolean
    }
  | {
      source: 'dv-frame'
      frameId: string
      type: 'dblclick'
      elementId: ElementId
      rect: ElementRect
    }
  | {
      source: 'dv-frame'
      frameId: string
      /**
       * Right-click in select mode. `clientX/Y` are in the frame's viewport
       * (before canvas zoom). ScreenFrame also replays it as a bubbling
       * `contextmenu` MouseEvent on the iframe element at app coordinates, so
       * ordinary `onContextMenu` handlers on the canvas fire.
       */
      type: 'contextmenu'
      elementId: ElementId | null
      rect: ElementRect | null
      clientX: number
      clientY: number
      shiftKey: boolean
      metaKey: boolean
      ctrlKey: boolean
      altKey: boolean
    }
  | { source: 'dv-frame'; frameId: string; type: 'resize'; contentHeight: number }
  /** A press inside the frame in prototype mode (so the app can select the frame). Additive. */
  | { source: 'dv-frame'; frameId: string; type: 'activate' }
  | {
      source: 'dv-frame'
      frameId: string
      /**
       * Boxes for the tracked elements (see `track`), the highlighted one and
       * the hovered one. Sent whenever any of them may have moved; `null` means
       * the element isn't in the document.
       */
      type: 'boxes'
      boxes: Record<string, ElementBox | null>
      hoverId: ElementId | null
    }
  | {
      source: 'dv-frame'
      frameId: string
      /** Keys pressed while focus is inside the frame (select mode: all; prototype mode: Escape and Cmd/Ctrl chords). */
      type: 'keydown'
      key: string
      code: string
      metaKey: boolean
      ctrlKey: boolean
      shiftKey: boolean
      altKey: boolean
      repeat: boolean
    }
  /**
   * A paste while focus is inside the frame (not into a field), with the
   * clipboard's image if it holds one. Additive.
   */
  | { source: 'dv-frame'; frameId: string; type: 'paste'; image: Blob | null }
  | {
      source: 'dv-frame'
      frameId: string
      /**
       * The frame's current DOM and compiled CSS, for a static stand-in when
       * the canvas culls the frame (see snapshot.ts). Sent a moment after the
       * html or theme settles, and on `request-snapshot`.
       */
      type: 'snapshot'
      html: string
      css: string
      fontsUrl: string | null
      viewportWidth: number
      viewportHeight: number
      scrollY: number
      contentHeight: number
    }
  | {
      source: 'dv-frame'
      frameId: string
      type: 'wheel'
      deltaX: number
      deltaY: number
      ctrlKey: boolean
      metaKey: boolean
      clientX: number
      clientY: number
    }
  | {
      source: 'dv-frame'
      frameId: string
      /** Inline text editing started on this element (after `edit-text`). */
      type: 'text-edit-start'
      elementId: ElementId
    }
  | {
      source: 'dv-frame'
      frameId: string
      /**
       * Inline text editing ended (Enter, blur, click elsewhere or Escape).
       * `html` is the element's new inner HTML (untrusted; the app sanitises
       * it), or null when nothing changed or the edit was cancelled.
       */
      type: 'text-edit'
      elementId: ElementId
      html: string | null
    }
  | {
      source: 'dv-frame'
      frameId: string
      /**
       * Where the element being dragged would land, in the frame's viewport:
       * a line (zero width or height) between elements, or the box of an empty
       * container. Null when it would not move, and when the drag ends.
       */
      type: 'element-drag'
      drop: ElementRect | null
    }
  | {
      source: 'dv-frame'
      frameId: string
      /** The selected element was dropped somewhere new (see `highlight.movable`). */
      type: 'element-move'
      elementId: ElementId
      targetId: ElementId
      place: MovePlace
    }
  | {
      source: 'dv-frame'
      frameId: string
      /** A selected element with a fixed spot (a drawn shape or text) was dragged to `x`, `y`. */
      type: 'element-place'
      elementId: ElementId
      x: number
      y: number
    }

/** app → iframe */
export type AppToFrame =
  | { target: 'dv-frame'; type: 'set-html'; html: string }
  | { target: 'dv-frame'; type: 'set-theme'; css: string; fontsUrl: string | null }
  | { target: 'dv-frame'; type: 'set-interactive'; interactive: boolean }
  /** Pin vh units to the device viewport (null: the iframe's own height). */
  | { target: 'dv-frame'; type: 'set-viewport-height'; height: number | null }
  /** The selected element. `movable`: it can be dragged to another place in the page. */
  | { target: 'dv-frame'; type: 'highlight'; elementId: ElementId | null; movable?: boolean }
  | { target: 'dv-frame'; type: 'request-rect'; elementId: ElementId }
  /** Elements whose boxes the frame should keep reporting (e.g. hovered in the layers panel). */
  | { target: 'dv-frame'; type: 'track'; elementIds: ElementId[] }
  /** Show an element with this inline style while it is being resized; the app commits it after. */
  | { target: 'dv-frame'; type: 'preview-style'; elementId: ElementId; style: string }
  /** Ask for a `snapshot` now. */
  | { target: 'dv-frame'; type: 'request-snapshot' }
  /** Scroll the frame so the element is visible. `block` defaults to 'nearest' (no move if already visible), `smooth` to true. */
  | {
      target: 'dv-frame'
      type: 'scroll-to'
      elementId: ElementId
      block?: 'nearest' | 'center' | 'start'
      smooth?: boolean
    }
  | AppToFrameEdit

/**
 * Inline text editing (additive). `edit-text` makes the element editable in
 * place if it holds only text and inline formatting (the frame answers
 * `text-edit-start`, or nothing for other elements). `end-edit` finishes any
 * edit in progress as if focus left it.
 */
export type AppToFrameEdit =
  | { target: 'dv-frame'; type: 'edit-text'; elementId: ElementId }
  | { target: 'dv-frame'; type: 'end-edit' }

export function isFrameMessage(data: unknown): data is FrameToApp {
  return (
    typeof data === 'object' && data !== null && (data as { source?: string }).source === 'dv-frame'
  )
}
