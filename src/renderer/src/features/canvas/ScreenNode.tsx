import { useEffect, useMemo, useRef } from 'react'
import { LayoutTemplate, Sparkles } from 'lucide-react'
import { isMicroflow, type Screen } from '@shared/types'
import { isBlankPage, rootElementIds } from '@shared/html/edit'
import { cn } from '../../lib/utils'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useSettings } from '../../state/settings-store'
import { ScreenFrame } from '../screens/ScreenFrame'
import { PrototypeFrame } from '../screens/PrototypeFrame'
import { ScreenSnapshot } from '../screens/ScreenSnapshot'
import type { ElementBox, FrameToApp } from '../screens/protocol'
import { useScreenDrag } from './useScreenDrag'
import { toggleId } from './geometry'
import { useCanvas } from './canvas-store'
import { forwardFrameKey } from '../variants/forwardKey'
import { pasteFromClipboard } from './paste-image'
import { ScreenDeviceToggle } from '../screens/DeviceToggle'
import { contentKey, useContentHeights, variantDisplayHeight } from '../screens/frame-heights'
import {
  askAI,
  canvasFrameId,
  commitTextEdit,
  moveElementTo,
  placeElementAt,
  startPendingTextEdit,
  startTextEdit,
} from './edit-actions'
import { FlowBadge, FlowModeToggle } from '../microflows/FlowChrome'
import { useFlowEditing } from '../microflows/flow-mode'

/**
 * One screen on the canvas: name label (drag handle), its current variant in a
 * frame, selection outline. Element selection comes from the iframe protocol.
 * Dragging the label moves the screen (and the rest of the selection), with
 * snapping; see useScreenDrag.
 * Resize handles live in ResizeHandles (screen space).
 * The desktop/mobile toggle sits at the frame's top-right, beside the name.
 *
 * Direct manipulation: clicking the page background (its root element)
 * selects the screen, like a frame in Figma; double-clicking text edits it in
 * place (committed as a new version on Enter/blur); dragging the selected
 * element moves it to another place in the page (a drawn shape or text stays
 * exactly where it's dropped); a blank page shows a "Describe what goes here" prompt that opens the chat.
 *
 * Microflows (screen.kind 'microflow') carry a "Flow" badge and a Play / Edit
 * toggle in place of the device toggle. In play mode (the default) the frame
 * is interactive: a microflow with a prototype script runs as a working mini
 * prototype in a PrototypeFrame (sandboxed, untrusted); one without runs the
 * declarative vocabulary in its screen frame. A press selects the frame. Edit
 * mode is always a plain ScreenFrame, so selection and text edits work.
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
  /** False when far off-screen: show the frame's last static copy instead of the iframe. */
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
  // The frame grows to the whole page; the device height is its viewport.
  useContentHeights()
  const height = variantDisplayHeight(variant?.id, screen.frame.width, screen.frame.height)
  const measureKey = variant ? contentKey(variant.id, screen.frame.width) : undefined
  const updateScreen = useProject((s) => s.updateScreen)
  const renaming = useCanvas((s) => s.renamingScreenId === screen.id)
  // Settings > Canvas: names above frames. A selected screen always shows its chip.
  const showLabel = useSettings((s) => s.settings.canvas?.showFrameLabels ?? true)
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const ids = useUI.getState().selectedScreenIds
    if (!ids.includes(screen.id)) selectScreens([screen.id])
    useCanvas.getState().openContextMenu({
      x: e.clientX,
      y: e.clientY,
      target: { kind: 'screen', screenId: screen.id },
    })
  }
  const drag = useScreenDrag(screen.id, zoom)
  const html = variant?.status === 'ready' ? variant.html : ''
  const roots = useMemo(() => (html ? rootElementIds(html) : []), [html])
  const blank = useMemo(() => !!html && isBlankPage(html), [html])
  const flow = isMicroflow(screen)
  const editingFlow = useFlowEditing(screen.id)
  // A microflow plays unless switched to edit; a blank one has nothing to play yet.
  const playing = flow && !editingFlow && !blank
  // With a prototype script it plays in its own sandboxed frame; without, the vocabulary runs.
  const prototype = playing && variant?.status === 'ready' && variant.script ? variant.script : null

  // Runs after ScreenFrame's own effects, so the frame already has the new html.
  const pendingText = useCanvas((s) => s.pendingText)
  useEffect(() => startPendingTextEdit(screen.id), [pendingText, html, screen.id])

  const frameBoxes = useRef<Record<string, ElementBox | null>>({})
  const onFrameMessage = (m: FrameToApp) => {
    if (m.type === 'ready') startPendingTextEdit(screen.id)
    // Playing a microflow: a press selects the frame (the click still runs the interaction).
    if (m.type === 'activate') {
      const ui = useUI.getState()
      if (ui.selectedElement || ui.selectedScreenIds.join() !== screen.id)
        selectScreens([screen.id])
    }
    if (m.type === 'select' && variant) {
      // The frame doesn't take focus on a click, so a field that had it (the chat) would
      // keep getting the keys: ⌘C, ⌘V and Delete now belong to the selection.
      const active = document.activeElement
      if (active instanceof HTMLElement && !(active instanceof HTMLIFrameElement)) active.blur()
      // The page root is the frame's background: it selects the screen, like Figma.
      const id = m.elementId && !roots.includes(m.elementId) ? m.elementId : null
      if (id) selectElement({ screenId: screen.id, variantId: variant.id, elementId: id })
      else if (m.shift) selectScreens(toggleId(useUI.getState().selectedScreenIds, screen.id))
      else selectScreens([screen.id])
    }
    // Space is held back: the frame sends no keyup, so hand mode would stick.
    if (m.type === 'keydown' && m.code !== 'Space' && m.key !== ' ') forwardFrameKey(m)
    if (m.type === 'paste') pasteFromClipboard(m.image)
    if (m.type === 'wheel')
      onWheel(m.deltaX, m.deltaY, m.ctrlKey || m.metaKey, m.clientX, m.clientY)
    if (m.type === 'dblclick' && useUI.getState().tool === 'move')
      startTextEdit(screen.id, m.elementId)
    if (m.type === 'text-edit-start')
      useCanvas.getState().setEditingText({ screenId: screen.id, elementId: m.elementId })
    if (m.type === 'text-edit') {
      useCanvas.getState().setEditingText(null)
      if (m.html !== null) commitTextEdit(screen.id, m.elementId, m.html)
    }
    if (m.type === 'element-move') moveElementTo(screen.id, m.elementId, m.targetId, m.place)
    if (m.type === 'element-place') placeElementAt(screen.id, m.elementId, m.x, m.y)
    if (m.type === 'boxes') {
      frameBoxes.current = m.boxes
      reportSelectionBox(m.boxes)
    }
  }

  /** Keep the selected element's canvas-space box for the floating toolbar. */
  const reportSelectionBox = (boxes: Record<string, ElementBox | null>) => {
    const sel = useUI.getState().selectedElement
    if (!sel || sel.screenId !== screen.id) return
    const b = boxes[sel.elementId]
    if (!b) return
    const rect = {
      x: screen.frame.x + b.x,
      y: screen.frame.y + b.y,
      width: b.width,
      height: b.height,
    }
    const cur = useCanvas.getState().selectionBox
    if (
      cur &&
      cur.screenId === screen.id &&
      cur.elementId === sel.elementId &&
      cur.rect.x === rect.x &&
      cur.rect.y === rect.y &&
      cur.rect.width === rect.width &&
      cur.rect.height === rect.height
    )
      return
    useCanvas.getState().setSelectionBox({ screenId: screen.id, elementId: sel.elementId, rect })
  }
  // The frame reports nothing when the screen itself moves, but the box moves with it.
  useEffect(() => reportSelectionBox(frameBoxes.current))

  return (
    <div
      className="absolute"
      style={{ left: screen.frame.x, top: screen.frame.y, width: screen.frame.width }}
    >
      {renaming ? (
        <LabelRename
          name={screen.name}
          zoom={zoom}
          width={screen.frame.width - 56 / zoom}
          onDone={(name) => {
            useCanvas.getState().setRenaming(null)
            if (name && name !== screen.name) updateScreen(screen.id, { name })
          }}
        />
      ) : (
        <div
          data-testid={`screen-label-${screen.id}`}
          className={cn(
            'absolute left-0 cursor-default select-none truncate',
            // Spec: selected frame gets an accent chip with white 11px text.
            selected
              ? 'rounded-xs bg-select text-brand-ink'
              : showLabel
                ? 'text-ink-2'
                : // Hidden by Settings: keep an invisible drag handle.
                  'text-transparent',
          )}
          style={{
            fontSize: 11 / zoom,
            lineHeight: `${16 / zoom}px`,
            padding: selected ? `0 ${4 / zoom}px` : 0,
            top: -20 / zoom,
            maxWidth: screen.frame.width - 56 / zoom,
          }}
          onPointerDown={drag.onPointerDown}
          onPointerMove={drag.onPointerMove}
          onPointerUp={drag.onPointerUp}
          onPointerCancel={drag.onPointerUp}
          onDoubleClick={() => useCanvas.getState().setRenaming(screen.id)}
          onContextMenu={openMenu}
        >
          {flow ? (
            <span className="flex min-w-0 items-center" style={{ gap: 4 / zoom }}>
              <span className="min-w-0 truncate">{screen.name}</span>
              <FlowBadge zoom={zoom} />
            </span>
          ) : (
            screen.name
          )}
        </div>
      )}
      <div className="absolute right-0" style={{ top: -26 / zoom }}>
        {flow ? (
          <FlowModeToggle screenId={screen.id} zoom={zoom} />
        ) : (
          <ScreenDeviceToggle screen={screen} zoom={zoom} />
        )}
      </div>
      <div
        className={cn(
          'relative bg-[var(--dv-page-bg,white)]',
          selected && 'outline outline-select',
        )}
        style={{
          height,
          outlineWidth: 1 / zoom,
          boxShadow: 'var(--shadow-frame)',
        }}
        onContextMenu={openMenu}
      >
        {variant?.html && !live ? (
          // Culled: the frame's last static copy (no iframe), white until it was ever live.
          <div className="h-full w-full" data-testid="screen-placeholder">
            <ScreenSnapshot
              frameId={`${screen.id}:${variant.id}`}
              width={screen.frame.width}
              height={height}
              viewportHeight={screen.frame.height}
            />
          </div>
        ) : variant?.html && prototype ? (
          <PrototypeFrame
            frameId={canvasFrameId(screen.id)}
            html={variant.html}
            script={prototype}
            tokens={tokens}
            width={screen.frame.width}
            height={height}
            viewportHeight={screen.frame.height}
            measureKey={measureKey}
            zoom={zoom}
            onMessage={onFrameMessage}
          />
        ) : variant?.html ? (
          <ScreenFrame
            frameId={canvasFrameId(screen.id)}
            snapshotKey={`${screen.id}:${variant.id}`}
            html={variant.html}
            tokens={tokens}
            width={screen.frame.width}
            height={height}
            viewportHeight={screen.frame.height}
            measureKey={measureKey}
            highlightId={selectedEl}
            movable
            hoverId={hoveredEl}
            zoom={zoom}
            interactive={playing}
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
        {blank && live && (
          <BlankFrameHint
            zoom={zoom}
            flow={flow}
            onAsk={() => {
              selectScreens([screen.id])
              askAI(flow ? 'Make a microflow that ' : undefined)
            }}
          />
        )}
      </div>
    </div>
  )
}

/** Centred in an empty frame: describe it to the AI, or add blocks by hand (or, for a microflow, start from a template). */
function BlankFrameHint({ zoom, onAsk, flow }: { zoom: number; onAsk(): void; flow?: boolean }) {
  const px = 1 / Math.max(zoom, 0.01)
  if (flow)
    return (
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <button
          type="button"
          data-testid="blank-frame-ask"
          className="pointer-events-auto flex items-center rounded-full bg-panel text-ink shadow-[var(--shadow-panel)] transition-colors hover:bg-panel-hover"
          style={{ fontSize: 13 * px, gap: 6 * px, padding: `${8 * px}px ${14 * px}px` }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onAsk}
        >
          <Sparkles className="text-ai" style={{ width: 14 * px, height: 14 * px }} />
          Describe the interaction
        </button>
        <button
          type="button"
          data-testid="blank-flow-templates"
          className="pointer-events-auto flex items-center text-ink-3 hover:text-ink"
          style={{ fontSize: 11 * px, marginTop: 8 * px, gap: 4 * px }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => useCanvas.getState().setFlowPicker(true)}
        >
          <LayoutTemplate style={{ width: 11 * px, height: 11 * px }} />
          or start from a template
        </button>
      </div>
    )
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
      <button
        type="button"
        data-testid="blank-frame-ask"
        className="pointer-events-auto flex items-center rounded-full bg-panel text-ink shadow-[var(--shadow-panel)] transition-colors hover:bg-panel-hover"
        style={{
          fontSize: 13 * px,
          gap: 6 * px,
          padding: `${8 * px}px ${14 * px}px`,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onAsk}
      >
        <Sparkles className="text-ai" style={{ width: 14 * px, height: 14 * px }} />
        Describe what goes here
      </button>
      <div className="text-ink-3" style={{ fontSize: 11 * px, marginTop: 8 * px }}>
        or press / to add a block
      </div>
    </div>
  )
}

/** Inline rename on the canvas label: Enter saves, Escape cancels, blur saves. */
function LabelRename({
  name,
  zoom,
  width,
  onDone,
}: {
  name: string
  zoom: number
  width: number
  onDone(name: string | null): void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const finish = (v: string | null) => {
    if (done.current) return
    done.current = true
    onDone(v)
  }
  return (
    <input
      ref={ref}
      aria-label="Screen name"
      defaultValue={name}
      className="absolute left-0 rounded-xs border-select bg-panel-2 text-ink outline-none"
      style={{
        top: -22 / zoom,
        fontSize: 11 / zoom,
        height: 18 / zoom,
        width,
        borderWidth: 1 / zoom,
        padding: `0 ${4 / zoom}px`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') finish(e.currentTarget.value.trim())
        else if (e.key === 'Escape') finish(null)
      }}
      onBlur={(e) => finish(e.currentTarget.value.trim())}
    />
  )
}
