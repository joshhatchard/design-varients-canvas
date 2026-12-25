import { useState } from 'react'
import type { Screen } from '@shared/types'
import { cn } from '../../lib/utils'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { ScreenFrame } from '../screens/ScreenFrame'
import type { FrameToApp } from '../screens/protocol'

/**
 * One screen on the canvas: name label (drag handle), its current variant in a
 * frame, selection outline. Element selection comes from the iframe protocol.
 * TODO(canvas workstream): resize handles, device toggle, context menu.
 */
export function ScreenNode({
  screen,
  zoom,
  onWheel,
}: {
  screen: Screen
  zoom: number
  onWheel: (dx: number, dy: number, zoomGesture: boolean, cx: number, cy: number) => void
}) {
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const updateScreen = useProject((s) => s.updateScreen)
  const selected = useUI((s) => s.selectedScreenIds.includes(screen.id))
  const selectedEl = useUI((s) =>
    s.selectedElement?.screenId === screen.id ? s.selectedElement.elementId : null,
  )
  // Hovering a layer row highlights the element when nothing is selected here.
  const hoveredEl = useUI((s) =>
    s.hoveredElement?.screenId === screen.id ? s.hoveredElement.elementId : null,
  )
  const selectScreens = useUI((s) => s.selectScreens)
  const selectElement = useUI((s) => s.selectElement)
  const variant = currentVariant(screen)
  const [drag, setDrag] = useState<{ x: number; y: number; fx: number; fy: number } | null>(null)

  const onFrameMessage = (m: FrameToApp) => {
    if (m.type === 'select' && variant) {
      if (m.elementId)
        selectElement({ screenId: screen.id, variantId: variant.id, elementId: m.elementId })
      else selectScreens([screen.id])
    }
    if (m.type === 'wheel')
      onWheel(m.deltaX, m.deltaY, m.ctrlKey || m.metaKey, m.clientX, m.clientY)
  }

  return (
    <div
      className="absolute"
      style={{ left: screen.frame.x, top: screen.frame.y, width: screen.frame.width }}
    >
      <div
        className={cn(
          'absolute -top-6 left-0 cursor-default truncate text-ui',
          selected ? 'text-brand' : 'text-ink-2',
        )}
        style={{ fontSize: 11 / zoom, top: -22 / zoom, maxWidth: screen.frame.width }}
        onPointerDown={(e) => {
          e.stopPropagation()
          selectScreens([screen.id])
          setDrag({ x: e.clientX, y: e.clientY, fx: screen.frame.x, fy: screen.frame.y })
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag) return
          updateScreen(screen.id, {
            frame: {
              ...screen.frame,
              x: drag.fx + (e.clientX - drag.x) / zoom,
              y: drag.fy + (e.clientY - drag.y) / zoom,
            },
          })
        }}
        onPointerUp={() => setDrag(null)}
      >
        {screen.name}
      </div>
      <div
        className={cn('relative bg-white shadow-lg', selected && 'outline outline-brand')}
        style={{ height: screen.frame.height, outlineWidth: 2 / zoom }}
      >
        {variant?.html ? (
          <ScreenFrame
            frameId={`${screen.id}:${variant.id}`}
            html={variant.html}
            tokens={tokens}
            width={screen.frame.width}
            height={screen.frame.height}
            highlightId={selectedEl ?? hoveredEl}
            onMessage={onFrameMessage}
          />
        ) : (
          <div
            className="flex h-full items-center justify-center bg-panel-2 text-ink-3"
            style={{ fontSize: 14 / zoom }}
          >
            {screen.variantGroups.length ? 'Pick a variant below' : 'Empty screen'}
          </div>
        )}
      </div>
    </div>
  )
}
