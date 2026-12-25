import { DV_ID_ATTR, isElementId, normalizeScreenHtml } from '../html/element-ids'
import type { ElementId } from '../types/ids'
import { sanitizeModelHtml } from './parse'

/**
 * Small direct edits ("make this heading bigger", "change the button text")
 * as id-addressed operations, so nothing outside the touched elements is
 * regenerated or can drift. The model returns `{"ops": [...]}`; we validate and
 * apply them to the screen HTML.
 *
 * Applying uses DOMParser, so it runs in the renderer and tests (happy-dom),
 * not in the main process.
 */
export type EditOp =
  /** Add and/or remove classes. */
  | { op: 'class'; id: ElementId; add?: string[]; remove?: string[] }
  /** Replace the element's whole class list. */
  | { op: 'setClass'; id: ElementId; value: string }
  /** Replace the element's text (only for elements without child elements). */
  | { op: 'text'; id: ElementId; value: string }
  | { op: 'attr'; id: ElementId; name: string; value: string | null }
  /** Replace the element (one root) with new markup; the root keeps the id. */
  | { op: 'replace'; id: ElementId; html: string }
  | { op: 'remove'; id: ElementId }
  | {
      op: 'insert'
      id: ElementId
      position: 'before' | 'after' | 'prepend' | 'append'
      html: string
    }

const ATTR_BLOCKLIST = /^(on|data-dv-id$|style$|srcdoc$)/i

export interface EditResult {
  html: string
  applied: number
  /** Ops that were skipped, with why. */
  skipped: { op: EditOp; reason: string }[]
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

const strArr = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined

/** Validate raw model JSON into typed ops. Unknown or malformed ops are dropped. */
export function coerceEditOps(raw: unknown): EditOp[] {
  const list = isObj(raw) && Array.isArray(raw.ops) ? raw.ops : Array.isArray(raw) ? raw : []
  const out: EditOp[] = []
  for (const o of list) {
    if (!isObj(o) || typeof o.id !== 'string' || !isElementId(o.id)) continue
    const id = o.id
    switch (o.op) {
      case 'class':
        out.push({ op: 'class', id, add: strArr(o.add), remove: strArr(o.remove) })
        break
      case 'setClass':
        if (typeof o.value === 'string') out.push({ op: 'setClass', id, value: o.value })
        break
      case 'text':
        if (typeof o.value === 'string') out.push({ op: 'text', id, value: o.value })
        break
      case 'attr':
        if (typeof o.name === 'string' && (typeof o.value === 'string' || o.value === null))
          out.push({ op: 'attr', id, name: o.name, value: o.value })
        break
      case 'replace':
        if (typeof o.html === 'string') out.push({ op: 'replace', id, html: o.html })
        break
      case 'remove':
        out.push({ op: 'remove', id })
        break
      case 'insert':
        if (
          typeof o.html === 'string' &&
          (o.position === 'before' ||
            o.position === 'after' ||
            o.position === 'prepend' ||
            o.position === 'append')
        )
          out.push({ op: 'insert', id, position: o.position, html: o.html })
        break
    }
  }
  return out
}

function parseFragment(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body
}

/**
 * Apply ops to screen HTML. When `scope` is given, ops may only touch that
 * element or its descendants (an edit on a selection stays inside it).
 */
export function applyEditOps(html: string, ops: EditOp[], scope?: ElementId): EditResult {
  const body = parseFragment(html)
  const skipped: EditResult['skipped'] = []
  let applied = 0
  const scopeEl = scope ? body.querySelector(`[${DV_ID_ATTR}="${scope}"]`) : null
  if (scope && !scopeEl) throw new Error(`Element ${scope} not found`)

  for (const op of ops) {
    const el = body.querySelector(`[${DV_ID_ATTR}="${op.id}"]`)
    if (!el) {
      skipped.push({ op, reason: 'element not found' })
      continue
    }
    if (scopeEl && !(scopeEl === el || scopeEl.contains(el))) {
      skipped.push({ op, reason: 'outside the selected element' })
      continue
    }
    if (
      scopeEl === el &&
      (op.op === 'remove' ||
        (op.op === 'insert' && (op.position === 'before' || op.position === 'after')))
    ) {
      // Removing the selection or inserting siblings would reach outside it.
      skipped.push({ op, reason: 'would change outside the selected element' })
      continue
    }
    switch (op.op) {
      case 'class': {
        for (const c of op.remove ?? []) if (c) el.classList.remove(c)
        for (const c of op.add ?? []) if (c) el.classList.add(c)
        break
      }
      case 'setClass':
        el.setAttribute('class', op.value.trim())
        break
      case 'text':
        if (el.children.length) {
          skipped.push({ op, reason: 'element has children; use replace' })
          continue
        }
        el.textContent = op.value
        break
      case 'attr':
        if (ATTR_BLOCKLIST.test(op.name) || !/^[a-z][\w:-]*$/i.test(op.name)) {
          skipped.push({ op, reason: `attribute ${op.name} not allowed` })
          continue
        }
        if (op.value === null) el.removeAttribute(op.name)
        else if (/^\s*(javascript|vbscript):/i.test(op.value)) {
          skipped.push({ op, reason: 'unsafe url' })
          continue
        } else el.setAttribute(op.name, op.value)
        break
      case 'replace': {
        const root = parseFragment(sanitizeModelHtml(op.html)).firstElementChild
        if (!root) {
          skipped.push({ op, reason: 'replacement has no root element' })
          continue
        }
        root.setAttribute(DV_ID_ATTR, op.id)
        el.replaceWith(root)
        break
      }
      case 'remove':
        el.remove()
        break
      case 'insert': {
        const frag = parseFragment(sanitizeModelHtml(op.html))
        const nodes = Array.from(frag.childNodes)
        if (!nodes.length) {
          skipped.push({ op, reason: 'nothing to insert' })
          continue
        }
        if (op.position === 'before') el.before(...nodes)
        else if (op.position === 'after') el.after(...nodes)
        else if (op.position === 'prepend') el.prepend(...nodes)
        else el.append(...nodes)
        break
      }
    }
    applied++
  }
  return { html: normalizeScreenHtml(body.innerHTML), applied, skipped }
}
