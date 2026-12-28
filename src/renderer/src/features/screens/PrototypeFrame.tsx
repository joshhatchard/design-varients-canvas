import { useEffect, useMemo, useRef, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import type { DesignTokens } from '@shared/types'
import { useProject } from '../../state/project-store'
import { buildPrototypeSrcDoc } from './prototype-srcdoc'
import { readPrototypeMessage, type PrototypeMessage } from './prototype-protocol'
import { toAppPoint } from './frame-events'
import { setContentHeight } from './frame-heights'

/** Messages a prototype frame hands on (wheel points already in app coordinates). */
export type PrototypeFrameMessage = Exclude<PrototypeMessage, { type: 'error' }>

/** How many times a prototype that navigated itself away is reset before it is switched off. */
const MAX_RESETS = 2

export interface PrototypeFrameProps {
  /** Unique per rendered frame. */
  frameId: string
  /** The microflow's html (sanitised here, like a screen frame). */
  html: string
  /** The prototype script (Variant.script). */
  script: string
  tokens: DesignTokens
  width: number
  height: number
  /** The frame's design height (vh units are pinned to it). */
  viewportHeight?: number
  /** Record the measured content height under this key (frame-heights.ts). */
  measureKey?: string
  /** Canvas zoom, so the error note keeps its size on screen. */
  zoom?: number
  onMessage?: (msg: PrototypeFrameMessage) => void
  className?: string
}

/**
 * A microflow playing as a working mini prototype: its html and its script in
 * a dedicated iframe, `sandbox="allow-scripts"` only (no same-origin, forms,
 * popups, modals or top navigation) with a strict CSP inside (see
 * prototype-srcdoc.ts). Messages are accepted only from this iframe's own
 * window and only from the allow-list in prototype-protocol.ts.
 *
 * Unlike ScreenFrame, the document is rebuilt when the html, script or theme
 * change (a prototype restarts from its first state). A script error shows a
 * small "Prototype error" note; Edit mode (a ScreenFrame) is unaffected.
 */
export function PrototypeFrame({
  frameId,
  html,
  script,
  tokens,
  width,
  height,
  viewportHeight,
  measureKey,
  zoom,
  onMessage,
  className,
}: PrototypeFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null)
  const viewportZoom = useProject((s) => s.project?.viewport.zoom ?? 1)
  const scale = Math.max(zoom ?? viewportZoom, 0.01)
  const [resets, setResets] = useState(0)
  const [error, setError] = useState<{ doc: string; message: string } | null>(null)

  const doc = useMemo(
    () => buildPrototypeSrcDoc({ frameId, html, script, tokens, viewportHeight }),
    [frameId, html, script, tokens, viewportHeight],
  )
  // A reset reloads the same document (the comment makes React set srcdoc again).
  const srcDoc = resets ? `${doc}<!-- reset ${resets} -->` : doc

  // A sandboxed frame can still navigate itself (location = ...). Once our
  // document has said it's ready, another load of it means it left: reset it.
  const loads = useRef<{ srcDoc: string; ready: string | null }>({ srcDoc: '', ready: null })
  const latest = useRef({ onMessage, measureKey, doc, srcDoc })
  useEffect(() => {
    latest.current = { onMessage, measureKey, doc, srcDoc }
  })

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const win = ref.current?.contentWindow
      // Only this frame's own window; anything else (another frame, a forged sender) is ignored.
      if (!win || e.source !== win) return
      const m = readPrototypeMessage(e.data, frameId)
      if (!m) return
      if (m.type === 'error') {
        setError({ doc: latest.current.doc, message: m.message })
        return
      }
      // A script can post this at any time; a real paste only happens in the focused frame.
      if (m.type === 'paste' && document.activeElement !== ref.current) return
      if (m.type === 'ready') loads.current.ready = latest.current.srcDoc
      if ((m.type === 'ready' || m.type === 'resize') && latest.current.measureKey)
        setContentHeight(latest.current.measureKey, m.contentHeight)
      let out: PrototypeFrameMessage = m
      if (m.type === 'wheel' && ref.current) {
        const p = toAppPoint(ref.current, m.clientX, m.clientY)
        out = { ...m, clientX: p.x, clientY: p.y }
      }
      latest.current.onMessage?.(out)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [frameId])

  const onLoad = () => {
    const l = loads.current
    if (l.srcDoc !== srcDoc) {
      l.srcDoc = srcDoc
      return
    }
    if (l.ready !== srcDoc) return
    l.ready = null
    setError({ doc, message: 'The prototype tried to open another page, so it was reset.' })
    setResets((r) => r + 1)
  }

  const s = (px: number) => px / scale
  const shownError = error && error.doc === doc ? error.message : null
  const off = resets > MAX_RESETS
  return (
    <div
      className={className}
      data-testid="prototype-frame"
      style={{ position: 'relative', width, height }}
    >
      {off ? (
        <div
          className="flex h-full w-full items-center justify-center bg-panel-2 text-ink-3"
          style={{ fontSize: s(12), padding: s(16) }}
        >
          This prototype kept leaving its frame, so it was stopped. Switch to Edit to fix it.
        </div>
      ) : (
        <iframe
          ref={ref}
          title={frameId}
          srcDoc={srcDoc}
          sandbox="allow-scripts"
          allow="accelerometer 'none'; camera 'none'; geolocation 'none'; gyroscope 'none'; microphone 'none'; payment 'none'; usb 'none'"
          referrerPolicy="no-referrer"
          data-prototype=""
          onLoad={onLoad}
          style={{
            width,
            height,
            border: 0,
            display: 'block',
            background: 'var(--dv-page-bg, white)',
          }}
        />
      )}
      {shownError && (
        <div
          role="status"
          data-testid="prototype-error"
          title={shownError}
          className="pointer-events-auto absolute flex max-w-[90%] items-center bg-panel text-ink shadow-[var(--shadow-panel)]"
          style={{
            left: s(8),
            bottom: s(8),
            gap: s(6),
            fontSize: s(11),
            padding: `${s(4)}px ${s(8)}px`,
            borderRadius: s(6),
          }}
        >
          <TriangleAlert
            className="shrink-0 text-danger"
            style={{ width: s(12), height: s(12) }}
            strokeWidth={1.75}
          />
          <span className="font-medium">Prototype error</span>
          <span className="min-w-0 truncate text-ink-3">{shownError}</span>
        </div>
      )}
    </div>
  )
}
