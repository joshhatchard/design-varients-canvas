import { newElementId } from '../ids'
import type { ElementId } from '../types/ids'
import { sanitizeTree, type SanitizeOptions } from './sanitize'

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

export interface NormalizeOptions extends SanitizeOptions {
  /**
   * The version this HTML replaces (for an edit, the parent variant's html).
   * Elements that came back without a valid id get the id of the element in
   * the same place in `previous` (same tag, same parent, same position among
   * siblings of that tag), or of the one element with the same tag and text.
   * This keeps selections and element-variant targets alive when the model
   * drops or garbles some ids.
   */
  previous?: string
}

/**
 * Ensure every element has a unique, valid data-dv-id and the markup is safe
 * (see sanitize.ts). Existing valid ids are kept; duplicates and invalid ids
 * are replaced, reusing ids from `opts.previous` where an element clearly
 * corresponds to one there.
 */
export function normalizeScreenHtml(html: string, opts: NormalizeOptions = {}): string {
  const body = parse(html)
  sanitizeTree(body, opts)
  const prev = opts.previous ? indexPrevious(parse(opts.previous)) : null

  // Ids already valid and unique in the new markup are reserved up front, so a
  // carried-over id can't collide with one that appears later in the document.
  const counts = new Map<string, number>()
  for (const el of Array.from(body.querySelectorAll(`[${DV_ID_ATTR}]`))) {
    const id = el.getAttribute(DV_ID_ATTR)
    if (isElementId(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const used = new Set<string>()
  const reserved = new Set([...counts.keys()])

  body.querySelectorAll('*').forEach((el) => {
    const current = el.getAttribute(DV_ID_ATTR)
    if (isElementId(current) && !used.has(current)) {
      used.add(current)
      return
    }
    const take = (id: string | undefined) =>
      id && !used.has(id) && !reserved.has(id) ? id : undefined
    let id =
      (prev && (take(prev.byPlace.get(placeKey(el))) ?? take(prev.byText.get(textKey(el))))) ||
      undefined
    while (!id || used.has(id) || reserved.has(id)) id = newElementId()
    used.add(id)
    el.setAttribute(DV_ID_ATTR, id)
  })
  return body.innerHTML
}

/** "parent id > tag : index among same-tag siblings". The parent is resolved first (document order). */
function placeKey(el: Element): string {
  const parent = el.parentElement
  const parentId = parent && parent.tagName !== 'BODY' ? parent.getAttribute(DV_ID_ATTR) : 'ROOT'
  let n = 0
  for (let s = el.previousElementSibling; s; s = s.previousElementSibling)
    if (s.tagName === el.tagName) n++
  return `${parentId ?? '?'}>${el.tagName}:${n}`
}

function textKey(el: Element): string {
  const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 80)
  return text ? `${el.tagName}|${text}` : ''
}

function indexPrevious(body: HTMLElement) {
  const byPlace = new Map<string, string>()
  const textCounts = new Map<string, { id: string; n: number }>()
  body.querySelectorAll(`[${DV_ID_ATTR}]`).forEach((el) => {
    const id = el.getAttribute(DV_ID_ATTR)
    if (!isElementId(id)) return
    byPlace.set(placeKey(el), id)
    const tk = textKey(el)
    if (tk) {
      const e = textCounts.get(tk)
      textCounts.set(tk, { id, n: (e?.n ?? 0) + 1 })
    }
  })
  const byText = new Map<string, string>()
  textCounts.forEach((v, k) => v.n === 1 && byText.set(k, v.id))
  byText.delete('')
  return { byPlace, byText }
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
  const original = target.outerHTML
  root.setAttribute(DV_ID_ATTR, id)
  target.replaceWith(root)
  // Children the model left without ids inherit them from the original subtree.
  return normalizeScreenHtml(body.innerHTML, { previous: original })
}

/** Short human label for an element, for chat context chips ("button 'Get started'"). */
export function describeElement(html: string, id: ElementId): string | null {
  const el = parse(html).querySelector(`[${DV_ID_ATTR}="${id}"]`)
  if (!el) return null
  const tag = el.tagName.toLowerCase()
  const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
  return text ? `${tag} "${text}"` : tag
}
