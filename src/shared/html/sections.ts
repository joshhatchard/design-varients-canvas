import type { ElementId } from '../types'
import { normalizeScreenHtml } from './element-ids'

/**
 * Add new sections to an existing screen without touching what's there.
 *
 * The fragment's top-level elements go inside the screen's root element,
 * before its footer if it has one (a direct child <footer>, or the last direct
 * child with role="contentinfo"), otherwise at the end. Existing elements keep
 * their data-dv-id values; new ones get fresh ids.
 */
export function appendSections(screenHtml: string, fragment: string): string {
  const doc = new DOMParser().parseFromString(`<body>${screenHtml}</body>`, 'text/html')
  const body = doc.body
  const root = body.firstElementChild ?? body
  const frag = new DOMParser().parseFromString(`<body>${fragment}</body>`, 'text/html').body
  const added = Array.from(frag.children)
  if (!added.length) throw new Error('No new sections came back')
  const children = Array.from(root.children)
  const footer = [...children]
    .reverse()
    .find((el) => el.tagName === 'FOOTER' || el.getAttribute('role') === 'contentinfo')
  for (const el of added) {
    const node = doc.importNode(el, true)
    if (footer) root.insertBefore(node, footer)
    else root.appendChild(node)
  }
  return normalizeScreenHtml(body.innerHTML, { previous: screenHtml })
}

const ID_ATTR = /data-dv-id="([^"]+)"/g

/**
 * The first element in `html` that isn't in `baseHtml`, by data-dv-id: where
 * an option starts to differ from the page it was made from (the new sections
 * of an extend). Null when nothing is new, or when everything is (a rethink).
 */
export function firstNewElementId(baseHtml: string, html: string): ElementId | null {
  const base = new Set(Array.from(baseHtml.matchAll(ID_ATTR), (m) => m[1]))
  if (!base.size) return null
  let kept = false
  for (const m of html.matchAll(ID_ATTR)) {
    if (base.has(m[1]!)) kept = true
    else return kept ? (m[1] as ElementId) : null
  }
  return null
}
