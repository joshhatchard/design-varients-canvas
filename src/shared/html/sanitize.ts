/**
 * Sanitiser for generated screen HTML.
 *
 * Screens are rendered in a sandboxed iframe, but the HTML is also stored,
 * exported as React code and shown again later, so it is cleaned on the way in:
 *
 * - no scripts, frames, embeds, `<style>`, `<link>`, `<meta>` or `<base>`
 * - no event handler attributes (`on*`) and no `srcdoc`, `action`, `formaction`
 * - links only to `#`, relative paths, `https:`, `mailto:` and `tel:`
 * - media (`src`, `srcset`, `poster`) only from `https:` (optionally a host
 *   allow-list) or `data:image/...`
 * - inline `style` attributes lose anything that can run code or load from
 *   other schemes (`expression()`, `javascript:`, `@import`, non-https `url()`)
 * - SVG animation elements (which can rewrite `href`) and `foreignObject` go
 * - comments go
 * - `data-dv-*` attributes only from the microflow vocabulary
 *   (shared/microflows/vocabulary.ts: id, name, action, state), and only with
 *   values that match its strict patterns
 *
 * Uses DOMParser, so it runs in the renderer and in tests (happy-dom), not in
 * the Electron main process.
 */

import { isAllowedDvAttr } from '../microflows/vocabulary'

export interface SanitizeOptions {
  /**
   * Hosts allowed for images and media. Undefined means any `https:` host.
   * Matches the host exactly or as a subdomain (`unsplash.com` allows
   * `images.unsplash.com`).
   */
  imageHosts?: string[]
}

/** Elements removed together with everything inside them. */
const DROP_TAGS = new Set([
  'script',
  'style',
  'link',
  'meta',
  'base',
  'title',
  'head',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'portal',
  'noscript',
  'template',
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
  'discard',
  'foreignobject',
])

const DROP_ATTRS = new Set([
  'srcdoc',
  'action',
  'formaction',
  'ping',
  'http-equiv',
  'target',
  'nonce',
])
const LINK_ATTRS = new Set(['href', 'xlink:href'])
const MEDIA_ATTRS = new Set(['src', 'poster', 'background', 'lowsrc', 'dynsrc'])

const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i
const UNSAFE_STYLE =
  /expression\s*\(|javascript\s*:|vbscript\s*:|@import|(?<![\w-])behavior\s*:|-moz-binding/i

/** Strip control characters and whitespace that browsers ignore inside URLs. */
function cleanUrl(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '')
}

function schemeOf(url: string): string | null {
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(cleanUrl(url))
  return m ? m[1]!.toLowerCase() : null
}

function hostAllowed(url: string, hosts: string[] | undefined): boolean {
  if (!hosts) return true
  try {
    const host = new URL(url).hostname.toLowerCase()
    return hosts.some((h) => host === h.toLowerCase() || host.endsWith(`.${h.toLowerCase()}`))
  } catch {
    return false
  }
}

/** Is this value safe for `href`? Relative and fragment links are fine. */
export function isSafeLinkUrl(value: string): boolean {
  const scheme = schemeOf(value.trim())
  if (scheme === null) return !/^\s*\/\//.test(value) // protocol-relative URLs pick up the frame's scheme
  return scheme === 'https' || scheme === 'mailto' || scheme === 'tel'
}

/** Is this value safe for `src`/`poster`? */
export function isSafeMediaUrl(value: string, opts: SanitizeOptions = {}): boolean {
  const v = cleanUrl(value.trim())
  if (SAFE_DATA_IMAGE.test(v)) return true
  return schemeOf(v) === 'https' && hostAllowed(v, opts.imageHosts)
}

function sanitizeSrcset(value: string, opts: SanitizeOptions): string | null {
  const parts = value
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  const kept = parts.filter((p) => isSafeMediaUrl(p.split(/\s+/)[0] ?? '', opts))
  return kept.length ? kept.join(', ') : null
}

/** Clean an inline style. Returns null if nothing safe is left. */
export function sanitizeStyle(value: string, opts: SanitizeOptions = {}): string | null {
  if (UNSAFE_STYLE.test(value)) return null
  const out = value.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (whole, _q: string, url: string) =>
    isSafeMediaUrl(url, opts) ? whole : 'none',
  )
  return out.trim() ? out : null
}

/**
 * Sanitise a parsed tree in place (the children of `container`). Returns how
 * many elements and attributes were removed, which is handy in tests and logs.
 */
export function sanitizeTree(container: ParentNode, opts: SanitizeOptions = {}): number {
  let removed = 0
  const doc = (container as Node).ownerDocument ?? (container as Document)

  // Comments first (TreeWalker over comment nodes only).
  const walker = doc.createTreeWalker(container as Node, 128 /* NodeFilter.SHOW_COMMENT */)
  const comments: Node[] = []
  while (walker.nextNode()) comments.push(walker.currentNode)
  comments.forEach((c) => c.parentNode?.removeChild(c))

  for (const el of Array.from(container.querySelectorAll('*'))) {
    if (!(container as Node).contains(el)) continue // inside an element removed above
    const tag = el.tagName.toLowerCase()
    if (DROP_TAGS.has(tag)) {
      el.remove()
      removed++
      continue
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase()
      const value = attr.value
      let keep: string | null = value
      if (name.startsWith('on') || DROP_ATTRS.has(name)) keep = null
      else if (name.startsWith('data-dv-')) keep = isAllowedDvAttr(name, value) ? value : null
      else if (LINK_ATTRS.has(name)) {
        // <use>/<image> in SVG may only point inside the document.
        if ((tag === 'use' || tag === 'image') && !value.trim().startsWith('#'))
          keep = tag === 'image' && isSafeMediaUrl(value, opts) ? value : null
        else if (!isSafeLinkUrl(value)) keep = null
      } else if (MEDIA_ATTRS.has(name)) keep = isSafeMediaUrl(value, opts) ? value : null
      else if (name === 'srcset') keep = sanitizeSrcset(value, opts)
      else if (name === 'style') keep = sanitizeStyle(value, opts)
      else if (/^(javascript|vbscript|data):/i.test(cleanUrl(value)) && name !== 'alt') keep = null // a URL-ish value on any other attribute

      if (keep === null) {
        el.removeAttribute(attr.name)
        removed++
      } else if (keep !== value) el.setAttribute(attr.name, keep)
    }
  }
  return removed
}

/** Sanitise an HTML string (a fragment, not a document). */
export function sanitizeScreenHtml(html: string, opts: SanitizeOptions = {}): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  sanitizeTree(doc.body, opts)
  return doc.body.innerHTML
}
