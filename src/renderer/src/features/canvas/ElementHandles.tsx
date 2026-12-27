import { useEffect, useMemo, useRef } from 'react'
import { isMicroflow, type CanvasViewport, type FrameRect, type Screen } from '@shared/types'
import { resizableElement, resizedStyle, type ResizedBox } from '@shared/html/edit'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useFlowEditing } from '../microflows/flow-mode'
import { sendToFrame } from '../screens/frame-registry'
import { useCanvas, type SelectionBox } from './canvas-store'
import { canvasFrameId, resizeElementTo } from './edit-actions'
import { HANDLES, handleCursor, resizeFrame, type Handle } from './resize'
import { canvasToScreen } from './viewport'

const SIZE = 8
const HIT = 18
/** Pointer travel (screen px) before a press becomes a resize. */
const DRAG_SLOP = 2

/**
 * One axis of a handle: its hit area reaches outwards from the edge, so a small
 * element can still be dragged and double-clicked between its handles.
 */
function axis(at: 'start' | 'middle' | 'end', from: number, length: number) {
  if (at === 'start') return { pos: from + SIZE / 2 - HIT, align: 'flex-end' }
  if (at === 'end') return { pos: from + length - SIZE / 2, align: 'flex-start' }
  return { pos: from + length / 2 - HIT / 2, align: 'center' }
}

/** Resize handles on the selected element, if it is a drawn shape or text. */
export function ElementHandles({ viewport }: { viewport: CanvasViewport }) {
  const sel = useUI((s) => s.selectedElement)
  const box = useCanvas((s) => s.selectionBox)
  const editing = useCanvas((s) => s.editingText)
  const screen = useProject((s) =>
    sel ? s.project?.screens.find((x) => x.id === sel.screenId) : undefined,
  )
  if (!sel || !screen || editing?.screenId === sel.screenId) return null
  if (box?.screenId !== sel.screenId || box.elementId !== sel.elementId) return null
  return (
    <Handles
      key={`${sel.screenId}/${sel.elementId}`}
      viewport={viewport}
      screen={screen}
      box={box}
    />
  )
}

/**
 * While dragging, the frame shows the new size itself (`preview-style`) and
 * reports the box back, which moves the outline, size label and these handles.
 * The release commits it as one edit. Shift keeps a shape's aspect ratio, Alt
 * resizes from the centre. Losing the selection (Escape) cancels.
 */
function Handles({
  viewport,
  screen,
  box: { elementId, rect },
}: {
  viewport: CanvasViewport
  screen: Screen
  box: SelectionBox
}) {
  const drag = useRef<{
    handle: Handle
    x: number
    y: number
    start: FrameRect
    style: string
    fixedHeight: boolean
    box: ResizedBox | null
  } | null>(null)
  const flowEditing = useFlowEditing(screen.id)
  const variant = currentVariant(screen)
  const html = variant?.status === 'ready' ? variant.html : ''
  const element = useMemo(() => resizableElement(html, elementId), [html, elementId])

  const preview = (style: string) =>
    sendToFrame(canvasFrameId(screen.id), {
      target: 'dv-frame',
      type: 'preview-style',
      elementId,
      style,
    })
  const end = (commit: boolean) => {
    const d = drag.current
    drag.current = null
    if (!d?.box) return
    if (!commit || !resizeElementTo(screen.id, elementId, d.box)) preview(d.style)
  }
  const latestEnd = useRef(end)
  useEffect(() => {
    latestEnd.current = end
  })
  useEffect(() => () => latestEnd.current(false), [])

  // A playing microflow takes the pointer itself.
  if (!element || (isMicroflow(screen) && !flowEditing)) return null
  const p = canvasToScreen(viewport, rect.x, rect.y)
  // Text is as tall as its content, so only its width can be dragged.
  const handles = element.fixedHeight ? HANDLES : HANDLES.filter((h) => h === 'e' || h === 'w')
  return (
    <>
      {handles.map((h) => {
        const x = axis(
          h.includes('w') ? 'start' : h.includes('e') ? 'end' : 'middle',
          p.x,
          rect.width * viewport.zoom,
        )
        const y = axis(
          h.includes('n') ? 'start' : h.includes('s') ? 'end' : 'middle',
          p.y,
          rect.height * viewport.zoom,
        )
        return (
          <div
            key={h}
            data-testid={`element-resize-${h}`}
            className="absolute flex"
            style={{
              left: x.pos,
              top: y.pos,
              width: HIT,
              height: HIT,
              justifyContent: x.align,
              alignItems: y.align,
              cursor: handleCursor(h),
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              drag.current = {
                handle: h,
                x: e.clientX,
                y: e.clientY,
                start: { x: element.x, y: element.y, width: rect.width, height: rect.height },
                style: element.style,
                fixedHeight: element.fixedHeight,
                box: null,
              }
              e.currentTarget.setPointerCapture?.(e.pointerId)
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d) return
              const dx = e.clientX - d.x
              const dy = e.clientY - d.y
              if (!d.box && Math.hypot(dx, dy) < DRAG_SLOP) return
              const { frame } = resizeFrame(
                d.start,
                d.handle,
                dx / viewport.zoom,
                dy / viewport.zoom,
                { keepAspect: e.shiftKey && d.fixedHeight, fromCenter: e.altKey, min: 1 },
              )
              d.box = d.fixedHeight ? frame : { x: frame.x, y: d.start.y, width: frame.width }
              preview(resizedStyle(d.style, d.box))
            }}
            onPointerUp={() => end(true)}
            onPointerCancel={() => end(false)}
          >
            <span
              className="pointer-events-none block rounded-[1px] border border-select bg-white"
              style={{ width: SIZE, height: SIZE }}
            />
          </div>
        )
      })}
    </>
  )
}
