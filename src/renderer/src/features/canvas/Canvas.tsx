import { useCallback, useEffect, useRef, useState } from 'react'
import type { CanvasViewport, Screen } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useAppEvent } from '../../lib/event-bus'
import { boundsOf, fitRect, panBy, zoomAt } from './viewport'
import { groupFramePositions, openGroup } from './layout'
import { ScreenNode } from './ScreenNode'
import { VariantGroupNodes } from '../variants/VariantGroupNodes'

/**
 * Infinite canvas: pans with space/hand-drag, middle mouse or two-finger scroll;
 * zooms with ctrl/cmd + scroll or pinch. Frames are real DOM (iframes) inside a
 * single transformed layer.
 *
 * TODO(canvas workstream): marquee select, multi-drag, snapping, rulers,
 * minimap, zoom menu, keyboard shortcuts (shift+1 fit, shift+2 selection).
 */
export function Canvas() {
  const viewport = useProject((s) => s.project?.viewport ?? { x: 0, y: 0, zoom: 1 })
  const screens = useProject((s) => s.project?.screens ?? [])
  const setViewport = useProject((s) => s.setViewport)
  const tool = useUI((s) => s.tool)
  const selectScreens = useUI((s) => s.selectScreens)
  const ref = useRef<HTMLDivElement>(null)
  const [spaceDown, setSpaceDown] = useState(false)
  const panning = useRef<{ x: number; y: number } | null>(null)
  const vpRef = useRef(viewport)
  vpRef.current = viewport

  const update = useCallback((v: CanvasViewport) => setViewport(v), [setViewport])

  const onWheel = useCallback(
    (deltaX: number, deltaY: number, zoomGesture: boolean, clientX: number, clientY: number) => {
      const rect = ref.current?.getBoundingClientRect()
      if (!rect) return
      const v = vpRef.current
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
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      )
        setSpaceDown(true)
    }
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpaceDown(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  const fit = useCallback(
    (rects: { x: number; y: number; width: number; height: number }[]) => {
      const b = boundsOf(rects)
      const el = ref.current
      if (b && el) update(fitRect(b, el.clientWidth, el.clientHeight))
    },
    [update],
  )
  const screenRects = (s: Screen) => {
    const g = openGroup(s)
    return [s.frame, ...(g ? groupFramePositions(s, g) : [])]
  }

  useAppEvent('canvas/zoom-to-fit', () => fit(screens.flatMap(screenRects)))
  useAppEvent('canvas/focus-screen', (e) => {
    const s = useProject.getState().project?.screens.find((x) => x.id === e.screenId)
    if (s) fit([s.frame])
  })
  useAppEvent('canvas/focus-group', (e) => {
    const s = useProject.getState().project?.screens.find((x) => x.id === e.screenId)
    if (s) fit(screenRects(s))
  })

  const handMode = tool === 'hand' || spaceDown

  return (
    <div
      ref={ref}
      data-testid="canvas"
      className="relative h-full w-full overflow-hidden bg-canvas"
      style={{ cursor: handMode ? (panning.current ? 'grabbing' : 'grab') : 'default' }}
      onPointerDown={(e) => {
        if (handMode || e.button === 1) {
          panning.current = { x: e.clientX, y: e.clientY }
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        } else if (e.target === ref.current) {
          selectScreens([])
        }
      }}
      onPointerMove={(e) => {
        if (!panning.current) return
        update(panBy(vpRef.current, e.clientX - panning.current.x, e.clientY - panning.current.y))
        panning.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={() => (panning.current = null)}
    >
      <Grid viewport={viewport} />
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          transform: `scale(${viewport.zoom}) translate(${-viewport.x}px, ${-viewport.y}px)`,
          pointerEvents: handMode ? 'none' : undefined,
        }}
      >
        {screens.map((s) => (
          <ScreenNode key={s.id} screen={s} zoom={viewport.zoom} onWheel={onWheel} />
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
      </div>
      {screens.length === 0 && <EmptyCanvasHint />}
      <div className="pointer-events-none absolute bottom-3 right-3 rounded bg-panel px-2 py-1 text-ui text-ink-2">
        {Math.round(viewport.zoom * 100)}%
      </div>
    </div>
  )
}

function Grid({ viewport }: { viewport: CanvasViewport }) {
  const size = 24 * viewport.zoom
  if (size < 6) return null
  return (
    <div
      className="pointer-events-none absolute inset-0 opacity-40"
      style={{
        backgroundImage: 'radial-gradient(circle, var(--color-line-strong) 1px, transparent 1px)',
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
        <div className="text-ink-2">No screens yet</div>
        <div className="mt-1">Ask in the chat, e.g. “Design a landing page”.</div>
      </div>
    </div>
  )
}
