import { bytesToBase64 } from './fonts'
import type { RenderedScreen } from './render'

/**
 * Rasterises a rendered screen to PNG without a screenshot API: the DOM and
 * its compiled CSS go into an SVG <foreignObject>, the SVG is drawn on a
 * canvas, and the canvas is encoded. An SVG image can't load anything
 * external, so fonts arrive as data URLs (fontCss) and images are inlined
 * here; an image that can't be fetched (CORS) is left blank.
 */
export interface PngOptions {
  /** Device pixel ratio of the output (1, 2, 3). Reduced automatically for very tall pages. */
  scale?: number
  /** Capture the whole page (default) or only the frame's viewport height. */
  fullPage?: boolean
  viewportHeight?: number
  /** Inlined @font-face CSS from embedGoogleFonts(). */
  fontCss?: string | null
  /** Largest canvas side in device pixels (browsers cap around 16k–32k). */
  maxSide?: number
  signal?: AbortSignal
}

const XHTML = 'http://www.w3.org/1999/xhtml'

async function toDataUrl(url: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(url, { signal, credentials: 'omit', mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    const bytes = new Uint8Array(await blob.arrayBuffer())
    return `data:${blob.type || 'image/png'};base64,${bytesToBase64(bytes)}`
  } catch {
    return null
  }
}

/** An image source as a data URL: data: kept, http(s) fetched (CORS permitting), anything else null. */
export async function inlineImageSrc(
  src: string,
  base: string,
  signal?: AbortSignal,
): Promise<string | null> {
  if (src.startsWith('data:image/')) return src
  let abs: string
  try {
    abs = new URL(src, base).href
  } catch {
    return null
  }
  return /^https?:/.test(abs) ? toDataUrl(abs, signal) : null
}

/** Clones the body with every remote <img> (and srcset) replaced by a data URL. */
async function inlinedBody(doc: Document, signal?: AbortSignal): Promise<HTMLElement> {
  const clone = doc.body.cloneNode(true) as HTMLElement
  const imgs = [...clone.querySelectorAll('img')]
  await Promise.all(
    imgs.map(async (img) => {
      img.removeAttribute('srcset')
      img.removeAttribute('loading')
      const src = img.getAttribute('src')
      if (!src || src.startsWith('data:')) return
      const data = await inlineImageSrc(src, doc.baseURI, signal)
      if (data) img.setAttribute('src', data)
      else img.removeAttribute('src')
    }),
  )
  // <picture> sources would point at remote files too.
  clone.querySelectorAll('source').forEach((s) => s.remove())
  return clone
}

export function svgForScreen(args: {
  bodyXhtml: string
  css: string
  width: number
  height: number
  htmlClass?: string
}): string {
  const { width, height } = args
  const css = args.css.replace(/]]>/g, ']]\\>')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<foreignObject x="0" y="0" width="${width}" height="${height}">` +
    `<html xmlns="${XHTML}"${args.htmlClass ? ` class="${args.htmlClass}"` : ''} style="width:${width}px;height:${height}px;overflow:hidden">` +
    `<head><style><![CDATA[${css}]]></style></head>` +
    args.bodyXhtml +
    `</html></foreignObject></svg>`
  )
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'sync'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not draw the screen'))
    img.src = src
  })
}

export async function screenToPng(
  screen: RenderedScreen,
  opts: PngOptions = {},
): Promise<Uint8Array> {
  const width = screen.width
  const height =
    opts.fullPage === false ? (opts.viewportHeight ?? screen.contentHeight) : screen.contentHeight
  const maxSide = opts.maxSide ?? 16_000
  const scale = Math.max(0.25, Math.min(opts.scale ?? 2, maxSide / width, maxSide / height))

  const body = await inlinedBody(screen.doc, opts.signal)
  body.style.margin = '0'
  body.style.minHeight = `${height}px`
  const bodyXhtml = new XMLSerializer().serializeToString(body)
  const svg = svgForScreen({
    bodyXhtml,
    css: `${opts.fontCss ?? ''}\n${screen.css}`,
    width,
    height,
    htmlClass: screen.doc.documentElement.className || undefined,
  })
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
  // Let the SVG's fonts decode before drawing.
  await new Promise((r) => setTimeout(r, 50))

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  const bg = screen.doc.defaultView?.getComputedStyle(screen.doc.body).backgroundColor
  if (bg && bg !== 'rgba(0, 0, 0, 0)') {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.scale(scale, scale)
  ctx.drawImage(img, 0, 0, width, height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error('Could not encode the PNG')
  return new Uint8Array(await blob.arrayBuffer())
}
