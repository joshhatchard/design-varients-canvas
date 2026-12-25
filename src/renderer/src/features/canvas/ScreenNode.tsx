import type { Screen } from '@shared/types'
import { cn } from '../../lib/utils'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { ScreenFrame } from '../screens/ScreenFrame'
import type { FrameToApp } from '../screens/protocol'
import { useScreenDrag } from './useScreenDrag'
import { toggleId } from './geometry'
import { replayFrameKey } from './frame-keys'
import { ScreenDeviceToggle } from '../screens/DeviceToggle'

/**
 * One screen on the canvas: name label (drag handle), its current variant in a
 * frame, selection outline. Element selection comes from the iframe protocol.
 * Dragging the label moves the screen (and the rest of the selection), with
 * snapping; see useScreenDrag.
 * Resize handles live in ResizeHandles (screen space).
 * The desktop/mobile toggle sits at the frame's top-right, beside the name.
 * TODO(canvas workstream): context menu.
 */
export function ScreenNode({
  screen,
  zoom,
  onWheel,
  live = true,
}: {
  screen: Screen
  zoom: number
  onWheel: (dx: number, dy: number, zoomGesture: boolean, cx: number, cy: number) => void
  /** False when far off-screen: render a placeholder instead of the iframe. */
  live?: boolean
}) {
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const selected = useUI((s) => s.selectedScreenIds.includes(screen.id))
  const selectedEl = useUI((s) =>
    s.selectedElement?.screenId === screen.id ? s.selectedElement.elementId : null,
  )
  // Hovering a layer row outlines the element in the frame.
  const hoveredEl = useUI((s) =>
    s.hoveredElement?.screenId === screen.id ? s.hoveredElement.elementId : null,
  )
  const selectScreens = useUI((s) => s.selectScreens)
  const selectElement = useUI((s) => s.selectElement)
  const variant = currentVariant(screen)
  const drag = useScreenDrag(screen.id, zoom)

  const onFrameMessage = (m: FrameToApp) => {
    if (m.type === 'select' && variant) {
      if (m.elementId)
        selectElement({ screenId: screen.id, variantId: variant.id, elementId: m.elementId })
      else if (m.shift) selectScreens(toggleId(useUI.getState().selectedScreenIds, screen.id))
      else selectScreens([screen.id])
    }
    if (m.type === 'keydown') replayFrameKey(m)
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
          'absolute -top-6 left-0 cursor-default select-none truncate text-ui',
          selected ? 'text-brand' : 'text-ink-2',
        )}
        style={{ fontSize: 11 / zoom, top: -22 / zoom, maxWidth: screen.frame.width - 56 / zoom }}
        onPointerDown={drag.onPointerDown}
        onPointerMove={drag.onPointerMove}
        onPointerUp={drag.onPointerUp}
        onPointerCancel={drag.onPointerUp}
      >
        {screen.name}
      </div>
      <div className="absolute right-0" style={{ top: -26 / zoom }}>
        <ScreenDeviceToggle screen={screen} zoom={zoom} />
      </div>
      <div
        className={cn('relative bg-white shadow-lg', selected && 'outline outline-brand')}
        style={{ height: screen.frame.height, outlineWidth: 2 / zoom }}
      >
        {variant?.html && !live ? (
          <div className="h-full w-full bg-white" data-testid="screen-placeholder" />
        ) : variant?.html ? (
          <ScreenFrame
            frameId={`${screen.id}:${variant.id}`}
            html={variant.html}
            tokens={tokens}
            width={screen.frame.width}
            height={screen.frame.height}
            highlightId={selectedEl}
            hoverId={hoveredEl}
            zoom={zoom}
            streaming={variant.status === 'streaming'}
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
