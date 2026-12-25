import tailwindBrowser from '@tailwindcss/browser?raw'
import { googleFontsUrl, tokensToThemeCss } from '@shared/design-system/css'
import { cleanScreenHtml } from '@shared/export/sanitize'
import type { DesignTokens } from '@shared/types'

/**
 * Renders a screen in a hidden, same-origin iframe so export can read what the
 * canvas shows: the CSS Tailwind compiled for exactly the classes in use (for
 * offline HTML) and the laid-out DOM (for PNG).
 *
 * The canvas frames are sandboxed and can't be read from outside, so export
 * builds its own. Screen HTML goes through cleanScreenHtml() first, which
 * removes scripts and event handlers; the only script that runs is Tailwind's
 * own browser build.
 */
export interface RenderedScreen {
  doc: Document
  /** CSS compiled by Tailwind for this screen (theme variables, preflight, utilities). */
  css: string
  width: number
  /** Full content height (≥ the frame height). */
  contentHeight: number
  dispose(): void
}

export interface RenderOptions {
  html: string
  tokens: DesignTokens
  width: number
  height: number
  dark?: boolean
  /** Give up waiting for Tailwind / fonts after this long. Default 8 s. */
  timeoutMs?: number
}

const THEME_ID = 'dv-export-theme'

export function exportSrcDoc(o: Pick<RenderOptions, 'html' | 'tokens' | 'dark'>): string {
  const fonts = googleFontsUrl(o.tokens)
  return `<!doctype html><html${o.dark ? ' class="dark"' : ''}><head><meta charset="utf-8">
${fonts ? `<link rel="stylesheet" href="${fonts}">` : ''}
<script>${tailwindBrowser.replace(/<\/script/gi, '<\\/script')}</script>
<style type="text/tailwindcss" id="${THEME_ID}">${tokensToThemeCss(o.tokens).replace(/<\/style/gi, '<\\/style')}</style>
</head><body>${cleanScreenHtml(o.html)}</body></html>`
}

const nextFrame = (win: Window) =>
  new Promise<void>((r) => win.requestAnimationFrame(() => win.requestAnimationFrame(() => r())))

/** The <style> Tailwind's browser build writes into (no id, no type). */
function generatedStyle(doc: Document): HTMLStyleElement | null {
  return (
    [...doc.head.querySelectorAll('style')].find(
      (s) => !s.id && !s.getAttribute('type') && (s.textContent?.length ?? 0) > 0,
    ) ?? null
  )
}

export async function renderOffscreen(o: RenderOptions): Promise<RenderedScreen> {
  const timeoutMs = o.timeoutMs ?? 8000
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.tabIndex = -1
  Object.assign(iframe.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: `${o.width}px`,
    height: `${o.height}px`,
    border: '0',
    opacity: '0',
    pointerEvents: 'none',
  })
  const dispose = () => iframe.remove()
  try {
    const loaded = new Promise<void>((resolve) =>
      iframe.addEventListener('load', () => resolve(), { once: true }),
    )
    iframe.srcdoc = exportSrcDoc(o)
    document.body.appendChild(iframe)
    await withTimeout(loaded, timeoutMs, 'The screen took too long to load')
    const doc = iframe.contentDocument
    const win = iframe.contentWindow
    if (!doc || !win) throw new Error('Could not render the screen')

    // Wait for Tailwind to compile, then for its output to settle.
    const deadline = Date.now() + timeoutMs
    let last = ''
    let stable = 0
    while (Date.now() < deadline) {
      await nextFrame(win)
      const css = generatedStyle(doc)?.textContent ?? ''
      if (css && css === last) {
        if (++stable >= 2) break
      } else stable = 0
      last = css
    }
    if (!last) throw new Error('Tailwind did not produce any CSS for this screen')
    await withTimeout(
      doc.fonts.ready.then(() => undefined),
      4000,
      '',
    ).catch(() => undefined)
    await nextFrame(win)

    const contentHeight = Math.max(
      o.height,
      doc.documentElement.scrollHeight,
      doc.body.scrollHeight,
    )
    return { doc, css: last, width: o.width, contentHeight, dispose }
  } catch (e) {
    dispose()
    throw e
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms)
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}
