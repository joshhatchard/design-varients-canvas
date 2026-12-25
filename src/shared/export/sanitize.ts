import { sanitizeScreenHtml } from '../html/sanitize'

/**
 * Cleans generated screen HTML before it leaves the app or is rendered
 * outside a sandbox for export. Screens are meant to be script-free markup, but
 * the HTML comes from a model, so exports never trust it:
 *  - removes <script>, <iframe>, <object>, <embed>, <base>, <meta http-equiv>
 *  - removes on* event handler attributes
 *  - neutralises javascript: and vbscript: URLs
 *  - optionally removes the editor's data-dv-id attributes
 * Where a DOM exists (renderer, tests) it first runs the full DOM sanitiser
 * from shared/html; the string passes below are the fallback for the Electron
 * main process and a second line of defence.
 */
export interface CleanOptions {
  /** Remove data-dv-id attributes (default true: exports shouldn't carry editor ids). */
  stripIds?: boolean
}

const BLOCKED_PAIRED = ['script', 'iframe', 'object', 'noscript', 'template']
const BLOCKED_VOID = ['embed', 'base', 'link', 'meta']

export function cleanScreenHtml(html: string, opts: CleanOptions = {}): string {
  let out = typeof DOMParser === 'undefined' ? html : sanitizeScreenHtml(html)
  for (const tag of BLOCKED_PAIRED)
    out = out.replace(new RegExp(`<${tag}\\b[\\s\\S]*?(?:</${tag}\\s*>|$)`, 'gi'), '')
  for (const tag of BLOCKED_VOID) out = out.replace(new RegExp(`<${tag}\\b[^>]*>`, 'gi'), '')
  // Event handlers, quoted or not.
  out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  // Script URLs in any attribute.
  out = out.replace(
    /(\s(?:href|src|action|formaction|xlink:href|srcdoc)\s*=\s*)(["']?)\s*(?:javascript|vbscript):[^"'\s>]*\2/gi,
    '$1$2#$2',
  )
  if (opts.stripIds !== false) out = out.replace(/\s+data-dv-id\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
  return out
}

/** Escapes text for use inside an HTML attribute or text node. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
