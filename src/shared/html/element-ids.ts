import { newElementId } from '../ids'
import type { ElementId } from '../types/ids'

/**
 * Element id scheme.
 *
 * Every element in a screen's HTML carries `data-dv-id="el_xxxxxx"`. Ids are
 * assigned when markup enters the app (normalizeScreenHtml) and preserved by
 * the AI when it edits (prompts say "keep existing data-dv-id values"). This is
 * what makes element selection, element-level variants and targeted edits work:
 * an element variant is "replace the subtree with id X".
 *
 * These helpers use DOMParser, available in the renderer and in tests
 * (happy-dom). The main process never parses screen HTML.
 */
export const DV_ID_ATTR = 'data-dv-id'
export const ELEMENT_ID_RE = /^el_[0-9a-z]{4,12}$/

export function isElementId(value: string | null | undefined): value is ElementId {
  return !!value && ELEMENT_ID_RE.test(value)
}

function parse(html: string): HTMLElement {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  return doc.body
}

/**
 * Ensure every element has a unique, valid data-dv-id. Existing valid ids are
 * kept; duplicates and invalid ids are replaced. Scripts are removed.
 */
export function normalizeScreenHtml(html: string): string {
  const body = parse(html)
  body.querySelectorAll('script').forEach((s) => s.remove())
  const seen = new Set<string>()
  body.querySelectorAll('*').forEach((el) => {
    const current = el.getAttribute(DV_ID_ATTR)
    if (isElementId(current) && !seen.has(current)) {
      seen.add(current)
      return
    }
    let id = newElementId()
    while (seen.has(id)) id = newElementId()
    seen.add(id)
    el.setAttribute(DV_ID_ATTR, id)
  })
  return body.innerHTML
}

export function listElementIds(html: string): ElementId[] {
  const body = parse(html)
  return Array.from(body.querySelectorAll(`[${DV_ID_ATTR}]`))
    .map((el) => el.getAttribute(DV_ID_ATTR))
    .filter(isElementId)
}

/** Outer HTML of one element, or null if the id isn't present. */
export function getElementHtml(html: string, id: ElementId): string | null {
  const el = parse(html).querySelector(`[${DV_ID_ATTR}="${id}"]`)
  return el ? el.outerHTML : null
}

/**
 * Replace the element with `id` by `replacement` (one root element). The
 * replacement's root takes over the original id so selection survives.
 */
export function replaceElement(html: string, id: ElementId, replacement: string): string {
  const body = parse(html)
  const target = body.querySelector(`[${DV_ID_ATTR}="${id}"]`)
  if (!target) throw new Error(`Element ${id} not found`)
  const frag = parse(replacement)
  const root = frag.firstElementChild
  if (!root) throw new Error('Replacement has no root element')
  root.setAttribute(DV_ID_ATTR, id)
  target.replaceWith(root)
  return normalizeScreenHtml(body.innerHTML)
}

/** Short human label for an element, for chat context chips ("button 'Get started'"). */
export function describeElement(html: string, id: ElementId): string | null {
  const el = parse(html).querySelector(`[${DV_ID_ATTR}="${id}"]`)
  if (!el) return null
  const tag = el.tagName.toLowerCase()
  const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
  return text ? `${tag} "${text}"` : tag
}
