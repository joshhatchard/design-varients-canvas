import { useEffect, useMemo, useRef } from 'react'
import { googleFontsUrl, tokensToThemeCss } from '@shared/design-system/css'
import type { DesignTokens, ElementId } from '@shared/types'
import { buildSrcDoc } from './srcdoc'
import { isFrameMessage, type AppToFrame, type FrameToApp } from './protocol'

export interface ScreenFrameProps {
  /** Unique per rendered frame (a variant can be shown twice). */
  frameId: string
  html: string
  tokens: DesignTokens
  width: number
  height: number
  /** When true, clicks go to the page (prototype mode) instead of selecting elements. */
  interactive?: boolean
  highlightId?: ElementId | null
  onMessage?: (msg: FrameToApp) => void
  className?: string
}

/**
 * Renders one screen variant in a sandboxed iframe. The srcdoc is built once per
 * frame; later html/theme changes are pushed over postMessage (no reload, no flash).
 */
export function ScreenFrame({
  frameId,
  html,
  tokens,
  width,
  height,
  interactive = false,
  highlightId,
  onMessage,
  className,
}: ScreenFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null)
  const ready = useRef(false)
  const onMessageRef = useRef(onMessage)
  useEffect(() => {
    onMessageRef.current = onMessage
  })

  // Build srcdoc once per frame id; deliberately ignore later html/token changes here.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const srcDoc = useMemo(() => buildSrcDoc({ frameId, html, tokens, interactive }), [frameId])

  const send = (m: AppToFrame) => ref.current?.contentWindow?.postMessage(m, '*')

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (
        e.source !== ref.current?.contentWindow ||
        !isFrameMessage(e.data) ||
        e.data.frameId !== frameId
      )
        return
      if (e.data.type === 'ready') ready.current = true
      onMessageRef.current?.(e.data)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [frameId])

  useEffect(() => {
    if (ready.current) send({ target: 'dv-frame', type: 'set-html', html })
  }, [html])
  useEffect(() => {
    if (ready.current)
      send({
        target: 'dv-frame',
        type: 'set-theme',
        css: tokensToThemeCss(tokens),
        fontsUrl: googleFontsUrl(tokens),
      })
  }, [tokens])
  useEffect(() => {
    if (ready.current) send({ target: 'dv-frame', type: 'set-interactive', interactive })
  }, [interactive])
  useEffect(() => {
    send({ target: 'dv-frame', type: 'highlight', elementId: highlightId ?? null })
  }, [highlightId])

  return (
    <iframe
      ref={ref}
      title={frameId}
      srcDoc={srcDoc}
      sandbox="allow-scripts"
      style={{ width, height, border: 0, display: 'block', background: 'white' }}
      className={className}
    />
  )
}
