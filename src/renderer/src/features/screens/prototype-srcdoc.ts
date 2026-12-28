import tailwindBrowser from '@tailwindcss/browser?raw'
import { googleFontsUrl, tokensToThemeCss } from '@shared/design-system/css'
import { toRenderableHtml } from '@shared/html/partial'
import {
  PROTOTYPE_CSP,
  inlineScriptText,
  normalizePrototypeScript,
  wrapPrototypeScript,
} from '@shared/microflows/prototype'
import type { DesignTokens } from '@shared/types'

/**
 * The srcdoc for a microflow's prototype frame (Play mode): the screen HTML,
 * sanitised exactly as in a screen frame, plus the microflow's own script.
 *
 * Security model (see DESIGN.md, Microflows):
 * - the iframe is `sandbox="allow-scripts"` only: an opaque origin with no
 *   access to the app, storage, cookies, forms, popups, modals or top
 *   navigation (PrototypeFrame.tsx);
 * - this document carries a strict CSP (PROTOTYPE_CSP): no fetch, XHR,
 *   WebSocket, workers, frames or form posts; fonts from Google and https
 *   images only;
 * - the html still goes through the sanitiser (no scripts or handlers in it);
 *   the script is separate data and is only placed here, escaped so it can't
 *   end its own <script> element;
 * - the app trusts nothing the frame posts (prototype-protocol.ts).
 *
 * The same Tailwind browser build and token theme as srcdoc.ts make it look
 * identical to the screen frame Edit mode shows.
 */
export function buildPrototypeSrcDoc(args: {
  frameId: string
  html: string
  script?: string
  tokens: DesignTokens
  /** The frame's design height: vh units are pinned to it, as in screen frames. */
  viewportHeight?: number | null
}): string {
  const fonts = googleFontsUrl(args.tokens)
  const config: PrototypeBridgeConfig = {
    frameId: args.frameId,
    viewportHeight: args.viewportHeight ?? null,
  }
  const script = normalizePrototypeScript(args.script)
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${escapeAttr(PROTOTYPE_CSP)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
${fonts ? `<link rel="stylesheet" href="${escapeAttr(fonts)}">` : ''}
<script>${inlineScriptText(tailwindBrowser)}</script>
<style type="text/tailwindcss" id="dv-theme">${tokensToThemeCss(args.tokens).replace(/<\/style/gi, '<\\/style')}</style>
<style>#dv-root { display: flow-root; }</style>
</head><body>
<div id="dv-root">${toRenderableHtml(args.html)}</div>
<script>${inlineScriptText(`(${prototypeBridge.toString()})(${JSON.stringify(config)});`)}</script>
${script ? `<script>${inlineScriptText(wrapPrototypeScript(script, 'window.__dvReport'))}</script>` : ''}
</body></html>`
}

export interface PrototypeBridgeConfig {
  frameId: string
  viewportHeight: number | null
}

/**
 * Runs inside the prototype frame before the prototype's script. Like
 * frame-runtime.ts it is injected with `toString()`, so it must be
 * self-contained. It shares the document with untrusted code, which can
 * replace or imitate any of this: it is a convenience for honest prototypes
 * (canvas gestures and shortcuts keep working, errors are reported), not a
 * security boundary. Posts only prototype-protocol.ts messages.
 */
export function prototypeBridge(config: PrototypeBridgeConfig): void {
  const post = (m: Record<string, unknown>) =>
    parent.postMessage(Object.assign({ source: 'dv-proto', frameId: config.frameId }, m), '*')
  const root = document.getElementById('dv-root') as HTMLElement
  const html = document.documentElement

  const report = (e: unknown) => {
    const err = e as { message?: unknown } | null
    const message = String((err && typeof err === 'object' && err.message) || e || 'Error')
    post({ type: 'error', message: message.slice(0, 300) })
  }
  ;(window as unknown as { __dvReport: (e: unknown) => void }).__dvReport = report
  window.addEventListener('error', (e) => report(e.error || e.message))
  window.addEventListener('unhandledrejection', (e) => report(e.reason))

  // vh units follow the frame's design height, not the (taller) iframe, as in screen frames.
  const VH = /(-?\d*\.?\d+)[dsl]?vh\b/g
  const vh = document.createElement('style')
  vh.id = 'dv-vh'
  vh.textContent =
    ':root{--dv-vh:' +
    (config.viewportHeight && config.viewportHeight > 0
      ? config.viewportHeight / 100 + 'px'
      : '1vh') +
    '}'
  document.head.appendChild(vh)
  const pin = (s: Node) => {
    const el = s as Element
    if (el.nodeType !== 1 || el.tagName !== 'STYLE' || (el.id && el.id.indexOf('dv-') === 0)) return
    const text = el.textContent || ''
    VH.lastIndex = 0
    if (VH.test(text)) el.textContent = text.replace(VH, 'calc($1 * var(--dv-vh))')
  }
  document.querySelectorAll('style').forEach(pin)
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver((records) =>
      records.forEach((r) => {
        const t = r.target as Node
        pin(t.nodeType === 1 ? t : (t.parentNode as Node))
        r.addedNodes.forEach(pin)
      }),
    ).observe(document.head, { childList: true, subtree: true, characterData: true })

  const contentHeight = () =>
    Math.ceil(Math.max(root.scrollHeight, root.getBoundingClientRect().height))

  // A press selects the frame in the app (the prototype still gets it).
  document.addEventListener('pointerdown', () => post({ type: 'activate' }), true)
  // Links and forms don't take the prototype somewhere else.
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element | null
      const a = t && t.closest ? t.closest('a[href]') : null
      const href = a ? a.getAttribute('href') || '' : ''
      if (a && href.charAt(0) !== '#') e.preventDefault()
    },
    true,
  )
  document.addEventListener('submit', (e) => e.preventDefault(), true)
  // A paste outside the prototype's fields goes to the canvas.
  document.addEventListener(
    'paste',
    (e) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
      const files = Array.from(e.clipboardData?.files ?? [])
      post({ type: 'paste', image: files.find((f) => f.type.startsWith('image/')) ?? null })
    },
    true,
  )
  // Escape and Cmd/Ctrl chords also reach the app's shortcuts.
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' && !e.metaKey && !e.ctrlKey) return
      post({
        type: 'keydown',
        key: e.key,
        code: e.code,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        repeat: e.repeat,
      })
    },
    true,
  )
  // Wheel pans and zooms the canvas, unless the prototype has something to scroll.
  window.addEventListener(
    'wheel',
    (e) => {
      const scrollable = html.scrollHeight > innerHeight + 1 || html.scrollWidth > innerWidth + 1
      if (scrollable && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      post({
        type: 'wheel',
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        clientX: e.clientX,
        clientY: e.clientY,
      })
    },
    { passive: false },
  )
  if (typeof ResizeObserver !== 'undefined')
    new ResizeObserver(() => post({ type: 'resize', contentHeight: contentHeight() })).observe(root)
  const ready = () => post({ type: 'ready', contentHeight: contentHeight() })
  if (document.readyState === 'complete') ready()
  else window.addEventListener('load', ready)
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}
