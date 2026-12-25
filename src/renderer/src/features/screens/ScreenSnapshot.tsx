import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { SNAPSHOT_CONTAINER } from './snapshot'
import { useFrameSnapshot } from './snapshot-cache'

/** Add a Google Fonts stylesheet to the document once (fonts in a shadow root must be declared at document level). */
function ensureFonts(href: string) {
  const exists = Array.from(document.head.querySelectorAll('link[data-dv-fonts]')).some(
    (l) => l.getAttribute('href') === href,
  )
  if (exists) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  link.setAttribute('data-dv-fonts', '')
  document.head.appendChild(link)
}

/**
 * A culled screen frame: its last snapshot rendered without an iframe, inert
 * and script-free (see snapshot.ts). Drop it in where a ScreenFrame would go
 * with the same frameId and size. Shows `fallback` until the frame has been
 * live at least once.
 */
export function ScreenSnapshot({
  frameId,
  width,
  height,
  className,
  fallback,
  viewportHeight,
}: {
  frameId: string
  width: number
  height: number
  /** What 100vh meant in the live frame (its device viewport). Defaults to `height`. */
  viewportHeight?: number
  className?: string
  fallback?: ReactNode
}) {
  const snap = useFrameSnapshot(frameId)
  const host = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = host.current
    if (!el || !snap) return
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' })
    if (snap.fontsUrl) ensureFonts(snap.fontsUrl)
    root.innerHTML = `<style>${snap.css.replace(/<\/style/gi, '<\\/style')}
:host { display: block; }
.dv-snap-body { margin: 0; }</style><div class="dv-snap-body" style="transform: translateY(${-snap.scrollY}px)">${snap.html}</div>`
  }, [snap])

  if (!snap)
    return (
      <div
        className={className}
        data-testid="dv-snapshot-fallback"
        style={{ width, height, background: 'white' }}
      >
        {fallback}
      </div>
    )

  return (
    <div
      ref={host}
      className={className}
      data-testid="dv-snapshot"
      aria-hidden
      inert
      style={
        {
          width,
          height,
          position: 'relative',
          overflow: 'hidden',
          background: 'white',
          contain: 'strict',
          containerType: 'inline-size',
          containerName: SNAPSHOT_CONTAINER,
          pointerEvents: 'none',
          '--dv-vh': `${(viewportHeight ?? height) / 100}px`,
        } as CSSProperties
      }
    />
  )
}
