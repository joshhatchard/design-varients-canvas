import { newElementId } from '../ids'
import type { ElementId } from '../types/ids'
import { DV_ID_ATTR, normalizeScreenHtml } from './element-ids'

/**
 * Pure HTML transforms for direct manipulation on the canvas: blank frames,
 * inline text edits, delete, duplicate, paste, move and quick-insert blocks.
 *
 * Every transform keeps the data-dv-id of every element it doesn't create,
 * so selections, layers and element variants keep pointing at the same
 * elements. New elements get fresh ids. Output is normalised (sanitised, every
 * element has a unique id), like any markup entering the app.
 */

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body
}

function find(body: HTMLElement, id: ElementId): HTMLElement | null {
  return body.querySelector<HTMLElement>(`[${DV_ID_ATTR}="${id}"]`)
}

const isRoot = (el: Element) => el.parentElement?.tagName === 'BODY'

/** Root classes of a blank frame: a white page that stacks what you add. */
export const BLANK_ROOT_CLASS = 'flex min-h-screen flex-col gap-4 bg-background p-8 text-foreground'

/** A new, empty page: one root element with an id and nothing in it. */
export function blankPageHtml(): string {
  return `<main ${DV_ID_ATTR}="${newElementId()}" class="${BLANK_ROOT_CLASS}"></main>`
}

/** True when the page has no content: its root elements hold no elements and no text. */
export function isBlankPage(html: string): boolean {
  const body = parse(html)
  if ((body.textContent ?? '').trim()) return false
  return Array.from(body.children).every((root) => root.children.length === 0)
}

/** Ids of the page's top-level elements (usually one: the page root). */
export function rootElementIds(html: string): ElementId[] {
  return Array.from(parse(html).children)
    .map((el) => el.getAttribute(DV_ID_ATTR))
    .filter((id): id is ElementId => !!id)
}

/**
 * Replace one element's contents (an inline text edit), keeping the element,
 * its id and attributes. `innerHtml` is untrusted (it comes from a
 * contentEditable in the frame) and is sanitised. A lone trailing `<br>` that
 * editing leaves behind is dropped. Returns null if the element isn't there.
 */
export function setElementContent(html: string, id: ElementId, innerHtml: string): string | null {
  const body = parse(html)
  const el = find(body, id)
  if (!el) return null
  el.innerHTML = innerHtml.replace(/<br\s*\/?>\s*$/i, '')
  return normalizeScreenHtml(body.innerHTML, { previous: html })
}

/**
 * Remove one element. The page root can't be removed this way (a screen keeps
 * one root); returns null for it or for a missing id.
 */
export function removeElement(html: string, id: ElementId): string | null {
  const body = parse(html)
  const el = find(body, id)
  if (!el || isRoot(el)) return null
  el.remove()
  return body.innerHTML
}

/** Give an element and everything inside it fresh ids. */
function reassignIds(el: Element): void {
  el.setAttribute(DV_ID_ATTR, newElementId())
  el.querySelectorAll(`[${DV_ID_ATTR}]`).forEach((c) => c.setAttribute(DV_ID_ATTR, newElementId()))
}

/**
 * Duplicate one element right after itself. The copy and its children get new
 * ids. Returns null for the page root or a missing id.
 */
export function duplicateElement(
  html: string,
  id: ElementId,
): { html: string; newId: ElementId } | null {
  const body = parse(html)
  const el = find(body, id)
  if (!el || isRoot(el)) return null
  const copy = el.cloneNode(true) as HTMLElement
  reassignIds(copy)
  el.after(copy)
  return {
    html: normalizeScreenHtml(body.innerHTML),
    newId: copy.getAttribute(DV_ID_ATTR) as ElementId,
  }
}

/** The tree's shape: every element's tag and depth, in document order. */
function shape(el: Element, depth = 0): string {
  return Array.from(el.children)
    .map((c) => `${depth}${c.tagName};${shape(c, depth + 1)}`)
    .join('')
}

/** False when the parser would rearrange this tree (a table row in a div, a link in a link). */
const survivesParsing = (body: HTMLElement) => shape(parse(body.innerHTML)) === shape(body)

/** An element to paste: the page it was copied from (as it was then) and its id there. */
export interface CopiedElement {
  html: string
  elementId: ElementId
}

/**
 * Paste a copied element after `afterId`, or at the end of the page root when
 * that is the root, null or no longer on the page. Where the element can't
 * legally go (a block inside a paragraph) it lands after the nearest ancestor
 * that allows it. The copy and its children get new ids. Returns null if the
 * element is a page root, is missing, or fits nowhere.
 */
export function pasteElement(
  html: string,
  copied: CopiedElement,
  afterId?: ElementId | null,
): { html: string; newId: ElementId } | null {
  const source = find(parse(copied.html), copied.elementId)
  if (!source || isRoot(source)) return null
  const body = parse(html)
  if (!body.firstElementChild) body.innerHTML = blankPageHtml()
  const copy = body.ownerDocument.importNode(source, true)
  reassignIds(copy)
  const done = () => ({
    html: normalizeScreenHtml(body.innerHTML),
    newId: copy.getAttribute(DV_ID_ATTR) as ElementId,
  })
  const anchor = afterId ? find(body, afterId) : null
  for (let at = anchor; at && !isRoot(at); at = at.parentElement) {
    at.after(copy)
    if (survivesParsing(body)) return done()
    copy.remove()
  }
  let root: Element = anchor ?? body.lastElementChild!
  while (!isRoot(root)) root = root.parentElement!
  root.appendChild(copy)
  return survivesParsing(body) ? done() : null
}

export type MovePlace = 'before' | 'after' | 'inside'

/**
 * Move an element before, after or inside (at the end of) another one, ids and
 * all. Returns null when it can't go there: the page root, next to the page
 * root, into itself, a missing id, or a place HTML doesn't allow.
 */
export function moveElement(
  html: string,
  id: ElementId,
  targetId: ElementId,
  place: MovePlace,
): string | null {
  const body = parse(html)
  const el = find(body, id)
  const target = find(body, targetId)
  if (!el || !target || isRoot(el) || el.contains(target)) return null
  if (place === 'inside') target.appendChild(el)
  else if (isRoot(target)) return null
  else target[place](el)
  return survivesParsing(body) ? body.innerHTML : null
}

/** What the shape and text tools draw. */
export type DrawnKind = 'rect' | 'ellipse' | 'text'

const DRAWN_HTML: Record<DrawnKind, string> = {
  rect: '<div class="bg-border"></div>',
  // Not rounded-full: that makes a pill when the sides differ.
  ellipse: '<div class="rounded-[50%] bg-border"></div>',
  text: '<p class="text-base text-foreground">Text</p>',
}

/**
 * Add a drawn shape or text at a fixed spot on the page (px from its top-left
 * corner), on top of what's there. The box is an inline style, so it applies at
 * once instead of after Tailwind compiles a new class. Text takes its height
 * from its content, and its width too when none is given.
 */
export function insertDrawn(
  html: string,
  kind: DrawnKind,
  box: { x: number; y: number; width?: number; height?: number },
): { html: string; newId: ElementId } {
  const body = parse(html)
  if (!body.firstElementChild) body.innerHTML = blankPageHtml()
  const el = parse(DRAWN_HTML[kind]).firstElementChild!
  reassignIds(el)
  const width = box.width === undefined ? 'max-content' : `${box.width}px`
  const height = kind === 'text' || box.height === undefined ? '' : `;height:${box.height}px`
  el.setAttribute(
    'style',
    `position:absolute;left:${box.x}px;top:${box.y}px;width:${width}${height}`,
  )
  body.lastElementChild!.appendChild(el)
  return {
    html: normalizeScreenHtml(body.innerHTML),
    newId: el.getAttribute(DV_ID_ATTR) as ElementId,
  }
}

/** Move an element that has a fixed spot (see insertDrawn). Returns null for any other element. */
export function placeElement(html: string, id: ElementId, x: number, y: number): string | null {
  const body = parse(html)
  const el = find(body, id)
  if (!el || el.style.position !== 'absolute') return null
  el.style.left = `${x}px`
  el.style.top = `${y}px`
  return body.innerHTML
}

/** A resizable element's box: its spot, and its size (no height: it follows the content). */
export interface ResizedBox {
  x: number
  y: number
  width: number
  height?: number
}

/**
 * What resizing needs to know about an element that has a fixed spot (see
 * insertDrawn): its inline style, its spot, and whether its height is fixed
 * (a shape) or follows its content (text). Null for any other element.
 */
export function resizableElement(
  html: string,
  id: ElementId,
): { style: string; x: number; y: number; fixedHeight: boolean } | null {
  const el = find(parse(html), id)
  if (!el || el.style.position !== 'absolute') return null
  const { left, top, height } = el.style
  if (!left.endsWith('px') || !top.endsWith('px')) return null
  return {
    style: el.getAttribute('style') ?? '',
    x: parseFloat(left),
    y: parseFloat(top),
    fixedHeight: height.endsWith('px'),
  }
}

/** The inline style of a resizable element after giving it a new box. */
export function resizedStyle(style: string, box: ResizedBox): string {
  const el = parse('<div></div>').firstElementChild as HTMLElement
  el.setAttribute('style', style)
  el.style.left = `${box.x}px`
  el.style.top = `${box.y}px`
  el.style.width = `${box.width}px`
  if (box.height !== undefined) el.style.height = `${box.height}px`
  // Text wraps between words; a word wider than the box breaks instead of sticking out.
  else el.style.setProperty('overflow-wrap', 'break-word')
  return el.getAttribute('style') ?? ''
}

/** Resize an element that has a fixed spot. Returns null for any other element. */
export function resizeElement(html: string, id: ElementId, box: ResizedBox): string | null {
  const current = resizableElement(html, id)
  if (!current) return null
  const body = parse(html)
  find(body, id)!.setAttribute('style', resizedStyle(current.style, box))
  return body.innerHTML
}

export type BlockKind = 'heading' | 'paragraph' | 'button' | 'image' | 'card' | 'section'

export interface BlockDef {
  kind: BlockKind
  label: string
  description: string
  html: string
}

/**
 * Quick-insert blocks. Styled only with the semantic token utilities generated
 * screens use (bg-primary + text-primary-foreground, bg-surface,
 * text-muted-foreground, border-border, rounded-*, font-display), so a design
 * system change restyles them like everything else.
 */
export const BLOCKS: BlockDef[] = [
  {
    kind: 'heading',
    label: 'Heading',
    description: 'A section title',
    html: '<h2 class="font-display text-3xl font-semibold tracking-tight text-foreground">Heading</h2>',
  },
  {
    kind: 'paragraph',
    label: 'Paragraph',
    description: 'A line or two of text',
    html: '<p class="max-w-prose text-base text-muted-foreground">Write something here.</p>',
  },
  {
    kind: 'button',
    label: 'Button',
    description: 'A primary action',
    html: '<button type="button" class="inline-flex h-10 w-fit items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Button</button>',
  },
  {
    kind: 'image',
    label: 'Image',
    description: 'A placeholder to fill later',
    html: '<div role="img" aria-label="Image placeholder" class="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed border-border bg-muted text-sm text-muted-foreground">Image</div>',
  },
  {
    kind: 'card',
    label: 'Card',
    description: 'A title and description in a box',
    html: '<div class="rounded-lg border border-border bg-surface p-6 text-surface-foreground shadow-sm"><h3 class="font-display text-lg font-semibold">Card title</h3><p class="mt-2 text-sm text-muted-foreground">A short description of this card.</p></div>',
  },
  {
    kind: 'section',
    label: 'Section',
    description: 'A full-width block with a title',
    html: '<section class="w-full px-6 py-16"><div class="mx-auto max-w-6xl"><h2 class="font-display text-3xl font-semibold tracking-tight text-foreground">Section title</h2><p class="mt-4 max-w-prose text-muted-foreground">Describe what this section is for.</p></div></section>',
  },
]

export function blockHtml(kind: BlockKind): string {
  return BLOCKS.find((b) => b.kind === kind)!.html
}

/**
 * Insert a block after the element `afterId`. With no element, or when it's
 * the page root, the block goes at the end of the page root instead (a screen
 * keeps one root). A page with no root gets the block as its root's content.
 * Returns the new html and the id of the inserted block's root, or null if
 * `afterId` isn't on the page.
 */
export function insertBlock(
  html: string,
  kind: BlockKind,
  afterId?: ElementId | null,
): { html: string; newId: ElementId } | null {
  const body = parse(html)
  const block = parse(blockHtml(kind)).firstElementChild!
  reassignIds(block)
  const anchor = afterId ? find(body, afterId) : null
  if (afterId && !anchor) return null
  if (anchor && !isRoot(anchor)) anchor.after(block)
  else {
    let root = anchor ?? (body.lastElementChild as HTMLElement | null)
    if (!root) {
      body.innerHTML = blankPageHtml()
      root = body.firstElementChild as HTMLElement
    }
    root.appendChild(block)
  }
  return {
    html: normalizeScreenHtml(body.innerHTML),
    newId: block.getAttribute(DV_ID_ATTR) as ElementId,
  }
}
