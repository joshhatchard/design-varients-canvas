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
  | { source: 'dv-frame'; frameId: string; type: 'resize'; contentHeight: number }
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

/** app → iframe */
export type AppToFrame =
  | { target: 'dv-frame'; type: 'set-html'; html: string }
  | { target: 'dv-frame'; type: 'set-theme'; css: string; fontsUrl: string | null }
  | { target: 'dv-frame'; type: 'set-interactive'; interactive: boolean }
  | { target: 'dv-frame'; type: 'highlight'; elementId: ElementId | null }
  | { target: 'dv-frame'; type: 'request-rect'; elementId: ElementId }

export function isFrameMessage(data: unknown): data is FrameToApp {
  return (
    typeof data === 'object' && data !== null && (data as { source?: string }).source === 'dv-frame'
  )
}
