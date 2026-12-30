import { useCallback, useEffect, useRef, useState } from 'react'
import type { CanvasViewport, FrameRect, Screen, ScreenId } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useSettings } from '../../state/settings-store'
import { useAppEvent } from '../../lib/event-bus'
import {
  boundsOf,
  fitRect,
  nextZoomStep,
  panBy,
  screenToCanvas,
  visibleRect,
  zoomAt,
  zoomAtCenter,
} from './viewport'
import { openGroup } from './layout'
import { screenRects } from './drag'
import { rectFromPoints, rectsIntersect, screensInRect, unionIds } from './geometry'
import { registerCanvasCommands } from './commands'
import { useCanvas } from './canvas-store'
import { ScreenNode } from './ScreenNode'
import { CanvasNotes } from './CanvasNotes'
import { DesignSystemCards } from './DesignSystemCards'
import { designSystemColumnX, designSystemRect, designSystemRects } from './design-system-cards'
import { CanvasOverlay } from './CanvasOverlay'
import { Minimap } from './Minimap'
import { ElementHandles } from './ElementHandles'
import { SelectionHandles } from './ResizeHandles'
import { Rulers } from './Rulers'
import { isNearViewport } from './culling'
import { ZoomMenu } from './ZoomMenu'
import { ContextMenu } from './ContextMenu'
import { VariantGroupNodes } from '../variants/VariantGroupNodes'
import { SelectionToolbar } from './SelectionToolbar'
import { frameFromDrag, isDrawTool, type DrawTool } from './frame-tool'
import { createFrame, drawElement } from './edit-actions'
import { screenDisplayHeight, useContentHeights } from '../screens/frame-heights'

/**
 * Infinite canvas: pans with space/hand-drag, middle mouse or two-finger scroll;
 * zooms with ctrl/cmd + scroll or pinch. Frames are real DOM (iframes) inside a
 * single transformed layer. Drag on empty canvas draws a marquee (shift adds to
 * the selection); dragging a screen label moves the selection with snapping.
 * Overlays (marquee, guides, selection box), the minimap and the zoom menu sit
 * in screen space on top. Zoom commands are registered for shortcuts/menus
 * (see commands.ts).
 *
 * The one selected screen gets resize handles; rulers toggle with ⇧R; frames
 * far outside the view render a light placeholder instead of an iframe.
 *
 * Frame tool (F): drag anywhere to draw a new frame (a blank screen), or
 * click for one of the preset size. Rectangle (R), ellipse (O) and text (T)
 * draw an element the same way, on the frame under the pointer. A floating
 * toolbar by the selection inserts blocks and asks the AI about it.
 *
 * TODO(canvas workstream): cached snapshots for culled/low-zoom frames.
 */
const DEFAULT_VIEWPORT: CanvasViewport = { x: 0, y: 0, zoom: 1 }
const NO_SCREENS: Screen[] = []
/** Everything "zoom to fit" shows: screens (with open variants) and design systems. */
const allRects = () => {
  const p = useProject.getState().project
  return p ? [...p.screens.flatMap(screenRects), ...designSystemRects(p)] : []
}
/** Latest viewport for event handlers (read from the store, not during render). */
const getVp = () => useProject.getState().project?.viewport ?? DEFAULT_VIEWPORT

export function Canvas() {
  // Stable fallbacks: a fresh object per call would make the store selector loop.
  const viewport = useProject((s) => s.project?.viewport ?? DEFAULT_VIEWPORT)
  const hasProject = useProject((s) => !!s.project)
  const systemColumnX = useProject((s) => designSystemColumnX(s.project))
  const screens = useProject((s) => s.project?.screens ?? NO_SCREENS)
  const setViewport = useProject((s) => s.setViewport)
  const tool = useUI((s) => s.tool)
  const selectScreens = useUI((s) => s.selectScreens)
  const setMarquee = useCanvas((s) => s.setMarquee)
  const setFrameDraft = useCanvas((s) => s.setFrameDraft)
  const showMinimap = useCanvas((s) => s.showMinimap)
  const showRulers = useCanvas((s) => s.showRulers)
  const selectedIds = useUI((s) => s.selectedScreenIds)
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [spaceDown, setSpaceDown] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const panning = useRef<{ x: number; y: number } | null>(null)
  const marquee = useRef<{
    sx: number
    sy: number
    base: ScreenId[]
    additive: boolean
    moved: boolean
  } | null>(null)
  const drawing = useRef<{
    tool: DrawTool
    start: { x: number; y: number }
    rect: FrameRect | null
  } | null>(null)

  const update = useCallback((v: CanvasViewport) => setViewport(v), [setViewport])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const onWheel = useCallback(
    (deltaX: number, deltaY: number, zoomGesture: boolean, clientX: number, clientY: number) => {
      const rect = ref.current?.getBoundingClientRect()
      if (!rect) return
      const v = getVp()
      if (zoomGesture)
        update(
          zoomAt(v, v.zoom * Math.exp(-deltaY * 0.01), clientX - rect.left, clientY - rect.top),
        )
      else update(panBy(v, -deltaX, -deltaY))
    },
    [update],
  )

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const h = (e: WheelEvent) => {
      e.preventDefault()
      onWheel(e.deltaX, e.deltaY, e.ctrlKey || e.metaKey, e.clientX, e.clientY)
    }
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [onWheel])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (
        e.code === 'Space' &&
        !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable))
      )
        setSpaceDown(true)
    }
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpaceDown(false)
    const blur = () => setSpaceDown(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  const fit = useCallback(
    (rects: FrameRect[], maxZoom = 1, insets?: { top?: number; bottom?: number }) => {
      const b = boundsOf(rects)
      const el = ref.current
      if (b && el)
        update(fitRect(b, el.clientWidth - coveredRight(el), el.clientHeight, 80, maxZoom, insets))
    },
    [update],
  )

  useEffect(() => {
    const atCenter = (z: number) => {
      const el = ref.current
      if (el) update(zoomAtCenter(getVp(), z, el.clientWidth, el.clientHeight))
    }
    return registerCanvasCommands({
      zoomIn: () => atCenter(nextZoomStep(getVp().zoom, 1)),
      zoomOut: () => atCenter(nextZoomStep(getVp().zoom, -1)),
      zoomTo: (z) => atCenter(z),
      zoomToFit: () => fit(allRects()),
      zoomToRect: (rect) => fit([rect]),
      zoomToSelection: () => {
        const ids = useUI.getState().selectedScreenIds
        const sel = (useProject.getState().project?.screens ?? []).filter((s) => ids.includes(s.id))
        if (sel.length)
          fit(
            sel.map((s) => s.frame),
            2,
          )
        else fit(allRects())
      },
    })
  }, [fit, update])

  useAppEvent('canvas/zoom-to-fit', () => fit(allRects()))
  useAppEvent('canvas/focus-screen', (e) => {
    const s = useProject.getState().project?.screens.find((x) => x.id === e.screenId)
    if (s) fit([s.frame])
  })
  useAppEvent('canvas/focus-group', (e) => {
    const s = useProject.getState().project?.screens.find((x) => x.id === e.screenId)
    // Room for the selection toolbar and flip bar above, and the ways' captions below.
    if (s) fit(screenRects(s), 1, GROUP_FIT_INSETS)
  })

  const handMode = tool === 'hand' || spaceDown
  const drawMode = isDrawTool(tool) && !handMode
  const noteMode = (tool === 'sticky' || tool === 'comment') && !handMode
  // Off-screen frames drop their iframe (selected ones stay live). With no
  // measured size yet (first paint, tests) everything is live.
  const visible = size.width > 0 ? visibleRect(viewport, size.width, size.height) : null
  const currentSystemRect = designSystemRect(0, systemColumnX)
  const showSystemJump = hasProject && visible && !rectsIntersect(visible, currentSystemRect)
  useContentHeights()
  const isLive = (s: Screen) =>
    !visible ||
    selectedIds.includes(s.id) ||
    isNearViewport({ ...s.frame, height: screenDisplayHeight(s) }, visible)
  const selectionBounds = boundsOf(
    screens.filter((s) => selectedIds.includes(s.id)).map((s) => s.frame),
  )

  const localPoint = (clientX: number, clientY: number) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: clientX - r.left, y: clientY - r.top }
  }

  const endMarquee = () => {
    marquee.current = null
    setMarquee(null)
  }

  return (
    <div
      ref={ref}
      data-testid="canvas"
      className="relative h-full w-full select-none overflow-hidden bg-canvas"
      style={{
        cursor: handMode
          ? isPanning
            ? 'grabbing'
            : 'grab'
          : drawMode || noteMode
            ? 'crosshair'
            : 'default',
      }}
      onPointerDown={(e) => {
        if (handMode || e.button === 1) {
          e.preventDefault()
          panning.current = { x: e.clientX, y: e.clientY }
          setIsPanning(true)
          ref.current?.setPointerCapture?.(e.pointerId)
        } else if (noteMode && e.button === 0) {
          // Sticky and comment tools: one click drops one, then back to Move.
          // No default: the press would otherwise move focus off the new note's text box.
          e.preventDefault()
          const p = localPoint(e.clientX, e.clientY)
          const at = screenToCanvas(getVp(), p.x, p.y)
          const kind = tool as 'sticky' | 'comment'
          const id = useProject.getState().addNote({
            kind,
            x: kind === 'sticky' ? at.x - 100 : at.x,
            y: kind === 'sticky' ? at.y - 20 : at.y,
          })
          useUI.getState().setTool('move')
          if (id) useCanvas.getState().setEditingNote(id)
        } else if (isDrawTool(tool) && e.button === 0) {
          const p = localPoint(e.clientX, e.clientY)
          drawing.current = { tool, start: screenToCanvas(getVp(), p.x, p.y), rect: null }
          ref.current?.setPointerCapture?.(e.pointerId)
        } else if (e.button === 0 && e.target === ref.current) {
          const p = localPoint(e.clientX, e.clientY)
          marquee.current = {
            sx: p.x,
            sy: p.y,
            base: e.shiftKey ? useUI.getState().selectedScreenIds : [],
            additive: e.shiftKey,
            moved: false,
          }
          ref.current?.setPointerCapture?.(e.pointerId)
        }
      }}
      onPointerMove={(e) => {
        if (panning.current) {
          update(panBy(getVp(), e.clientX - panning.current.x, e.clientY - panning.current.y))
          panning.current = { x: e.clientX, y: e.clientY }
          return
        }
        const d = drawing.current
        if (d) {
          const p = localPoint(e.clientX, e.clientY)
          d.rect = frameFromDrag(d.start, screenToCanvas(getVp(), p.x, p.y), {
            square: e.shiftKey,
            // Shapes can be tiny when zoomed in: 3 screen px is a drag.
            min: d.tool === 'frame' ? undefined : 3 / getVp().zoom,
          })
          setFrameDraft(d.rect)
          return
        }
        const m = marquee.current
        if (!m) return
        const p = localPoint(e.clientX, e.clientY)
        if (!m.moved && Math.hypot(p.x - m.sx, p.y - m.sy) < 3) return
        m.moved = true
        const v = getVp()
        const rect = rectFromPoints(screenToCanvas(v, m.sx, m.sy), screenToCanvas(v, p.x, p.y))
        setMarquee(rect)
        const hits = screensInRect(useProject.getState().project?.screens ?? [], rect)
        selectScreens(unionIds(m.base, hits))
      }}
      onPointerUp={() => {
        if (panning.current) {
          panning.current = null
          setIsPanning(false)
        }
        const d = drawing.current
        if (d) {
          drawing.current = null
          setFrameDraft(null)
          if (d.tool !== 'frame') drawElement(d.tool, d.start, d.rect)
          else if (d.rect) createFrame(d.rect, d.rect)
          else createFrame({ x: Math.round(d.start.x), y: Math.round(d.start.y) })
        }
        const m = marquee.current
        if (m) {
          if (!m.moved && !m.additive) selectScreens([])
          endMarquee()
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        if (e.target === ref.current)
          useCanvas
            .getState()
            .openContextMenu({ x: e.clientX, y: e.clientY, target: { kind: 'canvas' } })
      }}
      onPointerCancel={() => {
        panning.current = null
        setIsPanning(false)
        drawing.current = null
        setFrameDraft(null)
        endMarquee()
      }}
    >
      <Grid viewport={viewport} />
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          transform: `scale(${viewport.zoom}) translate(${-viewport.x}px, ${-viewport.y}px)`,
          // Hand and drawing tools work over frames too, so frames don't take the pointer.
          pointerEvents: handMode || drawMode || noteMode ? 'none' : undefined,
        }}
      >
        {screens.map((s) => (
          <ScreenNode
            key={s.id}
            screen={s}
            zoom={viewport.zoom}
            onWheel={onWheel}
            live={isLive(s)}
          />
        ))}
        {screens.map((s) => {
          const g = openGroup(s)
          return g ? (
            <VariantGroupNodes
              key={g.id}
              screen={s}
              group={g}
              zoom={viewport.zoom}
              onWheel={onWheel}
            />
          ) : null
        })}
        <DesignSystemCards />
        <CanvasNotes zoom={viewport.zoom} />
      </div>
      <CanvasOverlay viewport={viewport} />
      {!handMode && !drawMode && !noteMode && <SelectionHandles viewport={viewport} />}
      {!handMode && !drawMode && !noteMode && <ElementHandles viewport={viewport} />}
      {!handMode && !drawMode && !noteMode && <SelectionToolbar viewport={viewport} />}
      {showRulers && size.width > 0 && (
        <Rulers viewport={viewport} size={size} selection={selectionBounds} />
      )}
      {screens.length === 0 && <EmptyCanvasHint />}
      <ContextMenu />
      <div
        className="absolute bottom-3 flex flex-col items-end gap-2"
        // Stay clear of floating side panels (Workspace sets --dv-safe-right).
        style={{ right: 'calc(var(--dv-safe-right, 0px) + 12px)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {showMinimap && screens.length > 0 && size.width > 0 && (
          <Minimap viewport={viewport} size={size} onViewport={update} />
        )}
        {showSystemJump && (
          <button
            type="button"
            className="rounded-md border border-line bg-panel px-2 py-1 text-ui text-ink hover:bg-panel-hover"
            onClick={() => fit([currentSystemRect])}
          >
            Show design system
          </button>
        )}
        <ZoomMenu zoom={viewport.zoom} />
      </div>
    </div>
  )
}

type CanvasBackground = 'dots' | 'grid' | 'none'

/** Canvas pattern from Settings > Canvas (`background`, falling back to `showGrid`). */
function useCanvasBackground(): CanvasBackground {
  return useSettings((s) => {
    const c = s.settings.canvas
    return c?.background ?? (c?.showGrid === false ? 'none' : 'dots')
  })
}

function Grid({ viewport }: { viewport: CanvasViewport }) {
  const kind = useCanvasBackground()
  const size = 20 * viewport.zoom
  if (kind === 'none' || size < 6) return null
  const image =
    kind === 'grid'
      ? 'linear-gradient(to right, var(--color-canvas-dot) 1px, transparent 1px), linear-gradient(to bottom, var(--color-canvas-dot) 1px, transparent 1px)'
      : 'radial-gradient(circle, var(--color-canvas-dot) 1px, transparent 1px)'
  return (
    <div
      data-testid={`canvas-bg-${kind}`}
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage: image,
        backgroundSize: `${size}px ${size}px`,
        backgroundPosition: `${-viewport.x * viewport.zoom}px ${-viewport.y * viewport.zoom}px`,
      }}
    />
  )
}

function EmptyCanvasHint() {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="text-center text-ui-lg text-ink-3">
        <div className="text-ink-2">Nothing here yet</div>
        <div className="mt-1">Ask in the chat, e.g. “Design a landing page”,</div>
        <div className="mt-1">or press F and drag to draw a frame.</div>
      </div>
    </div>
  )
}

/**
 * How much of the canvas's right edge a floating panel (the agent chat) covers,
 * so fitting frames into view keeps them out from under it.
 */
/** Extra room (screen px) when fitting an open variant group: chrome above the screen, captions below the cards. */
const GROUP_FIT_INSETS = { top: 48, bottom: 56 }

function coveredRight(canvas: HTMLElement): number {
  const panel = document.querySelector('[data-testid="agent-panel"]')?.closest('aside')
  if (!panel) return 0
  const c = canvas.getBoundingClientRect()
  const p = panel.getBoundingClientRect()
  const overlaps = p.width > 0 && p.left < c.right && p.right > c.left && p.top < c.bottom
  return overlaps ? Math.max(0, Math.min(c.right - p.left, c.width / 2)) : 0
}
