import { useEffect, useMemo, useRef, useState } from 'react'
import { googleFontsUrl, tokensToThemeCss } from '@shared/design-system/css'
import { toRenderableHtml } from '@shared/html/partial'
import type { DesignTokens, ElementId } from '@shared/types'
import { useProject } from '../../state/project-store'
import { buildSrcDoc } from './srcdoc'
import {
  isFrameMessage,
  type AppToFrame,
  type ElementBox,
  type ElementRect,
  type FrameToApp,
} from './protocol'
import { ScreenOverlay } from './ScreenOverlay'
import { replayContextMenu, toAppPoint } from './frame-events'
import { toSnapshot } from './snapshot'
import { setSnapshot } from './snapshot-cache'
import { registerFrame } from './frame-registry'
import { setContentHeight } from './frame-heights'

export interface ScreenFrameProps {
  /** Unique per rendered frame (a variant can be shown twice). */
  frameId: string
  /** Screen HTML. May be half-finished while streaming; it is sanitised here. */
  html: string
  tokens: DesignTokens
  width: number
  height: number
  /** When true, clicks go to the page (prototype mode) instead of selecting elements. */
  interactive?: boolean
  /** The selected element: drawn with the solid selection outline. */
  highlightId?: ElementId | null
  /** The selected element can be dragged to another place (`element-move` messages). */
  movable?: boolean
  /** Hover from outside the frame (e.g. the layers panel). The frame's own hover wins. */
  hoverId?: ElementId | null
  /** Canvas zoom, so outlines stay 1px on screen. Defaults to the project's viewport zoom. */
  zoom?: number
  /** Shows the AI "generating" strip along the bottom of the frame. */
  streaming?: boolean
  /**
   * Scroll the frame to the selected element when `highlightId` changes (e.g.
   * a layer was clicked). No-op when it's already visible. Default true.
   */
  scrollToSelection?: boolean
  /** Draw hover/selection outlines. Defaults to on, except in prototype mode. */
  showOutlines?: boolean
  /**
   * The device viewport height, when the frame is drawn taller than it (frames
   * that grow to their content): vh units inside are pinned to this.
   */
  viewportHeight?: number
  /** Record the page's measured height under this key (frame-heights.ts). */
  measureKey?: string
  /** Scroll so this element is at the top (e.g. a thumbnail showing what was added). */
  scrollToId?: ElementId | null
  /**
   * Key for this frame's static snapshots (snapshot-cache), when it differs
   * from the frame id: a canvas frame keeps one iframe per screen (no reload
   * when its version changes) but caches snapshots per version.
   */
  snapshotKey?: string
  onMessage?: (msg: FrameToApp) => void
  className?: string
}

/**
 * Renders one screen variant in a sandboxed iframe with hover and selection
 * outlines drawn on top. The srcdoc is built once per frame; later html/theme
 * changes are pushed over postMessage (no reload, no flash) and applied with a
 * DOM morph inside the frame, so streamed HTML grows in place.
 */
export function ScreenFrame({
  frameId,
  html,
  tokens,
  width,
  height,
  interactive = false,
  highlightId = null,
  movable = false,
  hoverId = null,
  zoom,
  streaming = false,
  showOutlines,
  scrollToSelection = true,
  viewportHeight,
  measureKey,
  scrollToId = null,
  snapshotKey,
  onMessage,
  className,
}: ScreenFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null)
  const ready = useRef(false)
  const viewportZoom = useProject((s) => s.project?.viewport.zoom ?? 1)
  const scale = zoom ?? viewportZoom
  const [boxes, setBoxes] = useState<Record<string, ElementBox | null>>({})
  const [drop, setDrop] = useState<ElementRect | null>(null)
  const [frameHover, setFrameHover] = useState<ElementId | null>(null)

  const safeHtml = useMemo(() => toRenderableHtml(html), [html])
  const theme = useMemo(
    () => ({ css: tokensToThemeCss(tokens), fontsUrl: googleFontsUrl(tokens) }),
    [tokens],
  )
  const trackIds = useMemo(
    () => [highlightId, hoverId].filter((x): x is ElementId => !!x),
    [highlightId, hoverId],
  )

  // Latest values, so they can be flushed when the frame reports ready.
  const latest = useRef({
    safeHtml,
    theme,
    interactive,
    highlightId,
    movable,
    trackIds,
    scrollToSelection,
    viewportHeight,
    measureKey,
    scrollToId,
    snapshotKey,
    onMessage,
  })
  useEffect(() => {
    latest.current = {
      safeHtml,
      theme,
      interactive,
      highlightId,
      movable,
      trackIds,
      scrollToSelection,
      viewportHeight,
      measureKey,
      scrollToId,
      snapshotKey,
      onMessage,
    }
  })

  // Build srcdoc once per frame id; deliberately ignore later html/token changes here.
  const srcDoc = useMemo(
    () => buildSrcDoc({ frameId, html, tokens, interactive, viewportHeight }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [frameId],
  )

  useEffect(() => {
    ready.current = false
    let unregister: (() => void) | null = null
    const send = (m: AppToFrame) => ref.current?.contentWindow?.postMessage(m, '*')
    const handler = (e: MessageEvent) => {
      if (
        e.source !== ref.current?.contentWindow ||
        !isFrameMessage(e.data) ||
        e.data.frameId !== frameId
      )
        return
      let m = e.data
      // Wheel points arrive in the frame's coordinates; zoom-about-the-pointer
      // needs them where the pointer is in the app.
      if (m.type === 'wheel' && ref.current) {
        const p = toAppPoint(ref.current, m.clientX, m.clientY)
        m = { ...m, clientX: p.x, clientY: p.y }
      }
      if (m.type === 'ready') {
        ready.current = true
        setDrop(null)
        const l = latest.current
        // Anything that changed between building the srcdoc and now.
        send({ target: 'dv-frame', type: 'set-viewport-height', height: l.viewportHeight ?? null })
        send({ target: 'dv-frame', type: 'set-html', html: l.safeHtml })
        send({ target: 'dv-frame', type: 'set-theme', ...l.theme })
        send({ target: 'dv-frame', type: 'set-interactive', interactive: l.interactive })
        send({
          target: 'dv-frame',
          type: 'highlight',
          elementId: l.highlightId,
          movable: l.movable,
        })
        send({ target: 'dv-frame', type: 'track', elementIds: l.trackIds })
        if (l.highlightId && l.scrollToSelection)
          send({ target: 'dv-frame', type: 'scroll-to', elementId: l.highlightId, smooth: false })
        if (l.scrollToId)
          send({
            target: 'dv-frame',
            type: 'scroll-to',
            elementId: l.scrollToId,
            block: 'start',
            smooth: false,
          })
        unregister?.()
        unregister = registerFrame(frameId, (msg) => {
          // Keys only reach the text when the app's focus is on this frame.
          if (msg.type === 'edit-text') ref.current?.focus()
          send(msg)
        })
      }
      if (m.type === 'boxes') {
        setBoxes(m.boxes)
        setFrameHover(m.hoverId)
      }
      if ((m.type === 'ready' || m.type === 'resize') && latest.current.measureKey)
        setContentHeight(latest.current.measureKey, m.contentHeight)
      if (m.type === 'element-drag') setDrop(m.drop)
      if (m.type === 'hover') setFrameHover(m.elementId)
      if (m.type === 'contextmenu' && ref.current) replayContextMenu(ref.current, m)
      // Keep the latest static copy for when the canvas culls this frame.
      if (m.type === 'snapshot') setSnapshot(latest.current.snapshotKey ?? frameId, toSnapshot(m))
      latest.current.onMessage?.(m)
    }
    window.addEventListener('message', handler)
    return () => {
      window.removeEventListener('message', handler)
      unregister?.()
    }
  }, [frameId])

  const send = (m: AppToFrame) => {
    if (ready.current) ref.current?.contentWindow?.postMessage(m, '*')
  }
  useEffect(() => send({ target: 'dv-frame', type: 'set-html', html: safeHtml }), [safeHtml])
  useEffect(() => send({ target: 'dv-frame', type: 'set-theme', ...theme }), [theme])
  useEffect(() => send({ target: 'dv-frame', type: 'set-interactive', interactive }), [interactive])
  useEffect(() => {
    send({ target: 'dv-frame', type: 'highlight', elementId: highlightId, movable })
    if (highlightId && latest.current.scrollToSelection)
      send({ target: 'dv-frame', type: 'scroll-to', elementId: highlightId })
  }, [highlightId, movable])
  useEffect(() => send({ target: 'dv-frame', type: 'track', elementIds: trackIds }), [trackIds])
  useEffect(
    () => send({ target: 'dv-frame', type: 'set-viewport-height', height: viewportHeight ?? null }),
    [viewportHeight],
  )
  useEffect(() => {
    if (scrollToId)
      send({
        target: 'dv-frame',
        type: 'scroll-to',
        elementId: scrollToId,
        block: 'start',
        smooth: false,
      })
  }, [scrollToId, safeHtml])

  const outlines = showOutlines ?? !interactive
  return (
    <div className={className} style={{ position: 'relative', width, height }}>
      <iframe
        ref={ref}
        title={frameId}
        srcDoc={srcDoc}
        sandbox="allow-scripts"
        style={{
          width,
          height,
          border: 0,
          display: 'block',
          background: 'var(--dv-page-bg, white)',
        }}
      />
      {outlines && (
        <ScreenOverlay
          boxes={boxes}
          hoverId={frameHover ?? hoverId}
          selectedId={highlightId}
          zoom={scale}
          drop={drop}
        />
      )}
      {streaming && (
        <div
          data-testid="dv-streaming"
          className="pointer-events-none absolute inset-x-0 bottom-0 animate-pulse"
          style={{
            height: 3 / Math.max(scale, 0.01),
            background: 'linear-gradient(90deg, transparent, #a78bfa, transparent)',
          }}
        />
      )}
    </div>
  )
}
