import { DV_ID_ATTR, normalizeScreenHtml } from '@shared/html/element-ids'
import { blockContainer } from './differences'

/**
 * "Mix": build a page from sections of several variants, e.g. the hero from A
 * and the pricing cards from B. Pure helpers; generation.ts commits the result.
 */

export interface Section {
  /** Position among the screen's top-level blocks. */
  index: number
  tag: string
  /** Short human name: Header, Hero, Footer, or the section's heading. */
  name: string
  html: string
}

const parseBody = (html: string) =>
  new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body

function sectionName(el: Element, index: number): string {
  const tag = el.tagName.toLowerCase()
  if (tag === 'header' || (tag === 'nav' && index === 0)) return 'Header'
  if (tag === 'nav') return 'Nav'
  if (tag === 'footer') return 'Footer'
  if (el.querySelector('h1')) return 'Hero'
  const heading = el.querySelector('h2, h3, h4')?.textContent?.trim().replace(/\s+/g, ' ')
  if (heading) return heading.length > 32 ? `${heading.slice(0, 31)}…` : heading
  if (el.querySelector('table')) return 'Table'
  if (el.querySelector('form, input')) return 'Form'
  const text = el.textContent?.trim().replace(/\s+/g, ' ')
  if (text) return text.length > 24 ? `${text.slice(0, 23)}…` : text
  return tag === 'img' ? 'Image' : 'Section'
}

/** A screen's top-level sections, in order. */
export function listSections(html: string): Section[] {
  const root = parseBody(html).firstElementChild
  if (!root) return []
  return Array.from(blockContainer(root).children).map((el, index) => ({
    index,
    tag: el.tagName.toLowerCase(),
    name: sectionName(el, index),
    html: el.outerHTML,
  }))
}

/**
 * The base screen with its sections replaced by `parts` (each one root
 * element, in order). The base keeps its root and wrappers, so page-level
 * styling (background, font, max width) stays. Ids that clash (the same
 * section picked twice) are renumbered.
 */
export function mixSections(baseHtml: string, parts: string[]): string {
  const body = parseBody(baseHtml)
  const root = body.firstElementChild
  if (!root) throw new Error('The base page is empty')
  const container = blockContainer(root)
  container.replaceChildren(
    ...parts.map((html) => {
      const el = parseBody(html).firstElementChild
      if (!el) throw new Error('A picked section is empty')
      return el
    }),
  )
  // Duplicate ids would confuse selection: drop the second copy's ids so
  // normalizeScreenHtml gives them new ones.
  const seen = new Set<string>()
  body.querySelectorAll(`[${DV_ID_ATTR}]`).forEach((el) => {
    const id = el.getAttribute(DV_ID_ATTR)!
    if (seen.has(id)) el.removeAttribute(DV_ID_ATTR)
    else seen.add(id)
  })
  return normalizeScreenHtml(body.innerHTML)
}
