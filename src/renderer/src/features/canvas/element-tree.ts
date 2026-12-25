import type { ElementId } from '@shared/types'
import { DV_ID_ATTR, isElementId } from '@shared/html/element-ids'

/**
 * The element tree of a screen variant for the layers panel, built from the
 * `data-dv-id` nodes in its HTML. Elements without an id are skipped, and
 * their id'd descendants are lifted to the nearest id'd ancestor.
 */
export type ElementKind = 'text' | 'image' | 'button' | 'link' | 'input' | 'list' | 'container'

export interface ElementNode {
  id: ElementId
  tag: string
  kind: ElementKind
  /** Row label: semantic name plus a short text snippet for leaf text. */
  label: string
  children: ElementNode[]
}

const TEXT_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'span',
  'label',
  'small',
  'strong',
  'em',
  'blockquote',
])
const NAMED: Record<string, string> = {
  header: 'Header',
  nav: 'Nav',
  main: 'Main',
  footer: 'Footer',
  section: 'Section',
  article: 'Article',
  aside: 'Aside',
  form: 'Form',
  ul: 'List',
  ol: 'List',
  li: 'List item',
  img: 'Image',
  svg: 'Icon',
  button: 'Button',
  a: 'Link',
  input: 'Input',
  textarea: 'Text area',
  select: 'Select',
  table: 'Table',
  div: 'Frame',
  h1: 'Heading 1',
  h2: 'Heading 2',
  h3: 'Heading 3',
  h4: 'Heading 4',
  h5: 'Heading 5',
  h6: 'Heading 6',
  p: 'Paragraph',
  span: 'Text',
  label: 'Label',
}

export function elementKind(tag: string): ElementKind {
  if (TEXT_TAGS.has(tag)) return 'text'
  if (tag === 'img' || tag === 'svg' || tag === 'picture' || tag === 'video') return 'image'
  if (tag === 'button') return 'button'
  if (tag === 'a') return 'link'
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'input'
  if (tag === 'ul' || tag === 'ol') return 'list'
  return 'container'
}

function snippet(el: Element, max = 32): string {
  const t = (el.textContent ?? '').trim().replace(/\s+/g, ' ')
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

function labelFor(el: Element, tag: string, kind: ElementKind, hasIdChildren: boolean): string {
  const aria =
    el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('placeholder')
  const name = NAMED[tag] ?? tag
  if (aria) return `${name} · ${aria.slice(0, 32)}`
  if (!hasIdChildren && (kind === 'text' || kind === 'button' || kind === 'link' || tag === 'li')) {
    const text = snippet(el)
    if (text) return text
  }
  return name
}

function walk(el: Element): ElementNode[] {
  const out: ElementNode[] = []
  for (const child of Array.from(el.children)) {
    const tag = child.tagName.toLowerCase()
    if (tag === 'script' || tag === 'style') continue
    const id = child.getAttribute(DV_ID_ATTR)
    // svg internals are noise in a layers panel.
    const kids = tag === 'svg' ? [] : walk(child)
    if (isElementId(id)) {
      const kind = elementKind(tag)
      out.push({
        id,
        tag,
        kind,
        label: labelFor(child, tag, kind, kids.length > 0),
        children: kids,
      })
    } else out.push(...kids)
  }
  return out
}

export function buildElementTree(html: string): ElementNode[] {
  if (!html.trim()) return []
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  return walk(doc.body)
}

/** Ids from the root down to `id` (inclusive), or [] when absent. */
export function pathTo(tree: ElementNode[], id: ElementId): ElementId[] {
  for (const n of tree) {
    if (n.id === id) return [n.id]
    const sub = pathTo(n.children, id)
    if (sub.length) return [n.id, ...sub]
  }
  return []
}
