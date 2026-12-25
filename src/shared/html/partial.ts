import { sanitizeTree, type SanitizeOptions } from './sanitize'

/**
 * Rendering half-finished HTML while a model is still streaming it.
 *
 * The HTML parser already closes open elements at end of input, so the only
 * things to fix are at the very end of the buffer: a tag that is still being
 * written (`<img src="https://exa`), an unfinished comment, or an entity that
 * isn't complete yet (`&nbs`). Cutting those avoids broken image requests and
 * stray characters flashing on screen.
 */
export function trimIncompleteTail(html: string): string {
  let out = html
  // An unfinished comment swallows everything after it; drop it.
  const commentStart = out.lastIndexOf('<!--')
  if (commentStart >= 0 && out.indexOf('-->', commentStart) < 0) out = out.slice(0, commentStart)

  const lt = out.lastIndexOf('<')
  // "a < b" in text is not a tag; only `<x`, `</` and `<!` (or a bare trailing `<`) start one.
  const startsTag = lt >= 0 && (lt === out.length - 1 || /[a-z/!]/i.test(out[lt + 1]!))
  if (startsTag && !hasTagEnd(out, lt)) out = out.slice(0, lt)

  return out.replace(/&#?[a-z0-9]{0,10}$/i, '')
}

/** Is the tag that starts at `lt` closed? Respects quoted attribute values. */
function hasTagEnd(s: string, lt: number): boolean {
  let quote: string | null = null
  for (let i = lt + 1; i < s.length; i++) {
    const c = s[i]
    if (quote) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '>') return true
  }
  return false
}

/**
 * Turn possibly-partial screen HTML into something safe to show in a frame:
 * trims the unfinished tail, lets the parser close open elements, sanitises.
 * Element ids are left as they are (ids are stamped once the screen is done).
 */
export function toRenderableHtml(html: string, opts: SanitizeOptions = {}): string {
  const doc = new DOMParser().parseFromString(
    `<body>${trimIncompleteTail(html)}</body>`,
    'text/html',
  )
  sanitizeTree(doc.body, opts)
  return doc.body.innerHTML
}
