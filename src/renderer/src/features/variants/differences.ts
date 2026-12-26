import { DV_ID_ATTR } from '@shared/html/element-ids'
import type { ElementId, Variant } from '@shared/types'

/**
 * "What's different" labels for sibling variants, worked out from their HTML
 * (no AI call): each option gets the few traits that set it apart, e.g.
 * "split layout · imagery" vs "4 sections · dark hero". Traits every option
 * shares are never mentioned, and traits most options share are skipped
 * unless an option has nothing of its own.
 */

type Traits = Record<string, string | null>

const body = (html: string) =>
  new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body

const classes = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/)
const has = (el: Element, re: RegExp) =>
  [el, ...Array.from(el.querySelectorAll('*'))].some((x) => classes(x).some((c) => re.test(c)))

/** The element whose children are a screen's sections: the root, minus plain single-child wrapper divs. */
export function blockContainer(root: Element): Element {
  let el = root
  while (
    el.children.length === 1 &&
    ['div', 'main'].includes(el.firstElementChild!.tagName.toLowerCase()) &&
    el.firstElementChild!.children.length > 0
  )
    el = el.firstElementChild!
  return el
}

/** Top-level blocks (sections) of a screen. */
export function contentBlocks(root: Element): Element[] {
  return Array.from(blockContainer(root).children)
}

function layoutOf(el: Element): string | null {
  const own = [el, ...Array.from(el.children)]
  const grid = own
    .flatMap(classes)
    .map((c) => /^(?:\w+:)?grid-cols-(\d+)$/.exec(c)?.[1])
    .find(Boolean)
  if (grid === '2') return 'split layout'
  if (grid) return `${grid}-column grid`
  if (own.some((x) => classes(x).includes('text-center') || classes(x).includes('items-center')))
    return 'centred'
  return 'left-aligned'
}

const TYPE_SIZES = [
  'text-3xl',
  'text-4xl',
  'text-5xl',
  'text-6xl',
  'text-7xl',
  'text-8xl',
  'text-9xl',
]
function typeScale(el: Element): string | null {
  let max = -1
  for (const x of [el, ...Array.from(el.querySelectorAll('*'))])
    for (const c of classes(x)) {
      const i = TYPE_SIZES.indexOf(c.replace(/^\w+:/, ''))
      if (i > max) max = i
    }
  if (max < 0) return 'small type'
  return max >= 3 ? 'big type' : 'medium type'
}

function toneOf(el: Element): string {
  const own = classes(el)
  if (own.some((c) => /^bg-(primary|foreground|secondary)$/.test(c))) return 'dark'
  if (own.some((c) => /^bg-(muted|surface|accent)$/.test(c))) return 'tinted'
  return 'light'
}

function count(n: number, one: string, many: string, none: string) {
  return n === 0 ? none : n === 1 ? `1 ${one}` : `${n} ${many}`
}

function pageTraits(html: string): Traits {
  const root = body(html).firstElementChild
  if (!root) return {}
  const blocks = contentBlocks(root)
  const first =
    blocks.find((b) => b.tagName.toLowerCase() !== 'header' && b.tagName.toLowerCase() !== 'nav') ??
    blocks[0] ??
    root
  return {
    sections: count(blocks.length, 'section', 'sections', 'empty'),
    hero: layoutOf(first),
    tone: toneOf(first) === 'light' ? null : `${toneOf(first)} hero`,
    image: root.querySelector('img, svg image, picture') ? 'imagery' : 'no imagery',
    table: root.querySelector('table') ? 'table' : null,
    form: root.querySelector('form, input') ? 'form' : null,
    type: typeScale(first),
  }
}

function elementTraits(html: string, id: ElementId): Traits {
  const el = body(html).querySelector(`[${DV_ID_ATTR}="${id}"]`)
  if (!el) return {}
  const buttons = el.querySelectorAll('button, a[class*="bg-"], a[class*="border"]').length
  return {
    layout: el.children.length > 1 ? layoutOf(el) : null,
    tone: toneOf(el),
    shape: has(el, /^rounded-full$/)
      ? 'pill shapes'
      : has(el, /^rounded-(none|sm)$/)
        ? 'square corners'
        : 'rounded',
    image: el.querySelector('img, picture') ? 'image' : 'no image',
    buttons: count(buttons, 'button', 'buttons', 'no buttons'),
    type: typeScale(el),
    border: has(el, /^border(-\w+)?$/) ? 'outlined' : null,
  }
}

/**
 * One label per variant ('' when nothing sets it apart or it isn't ready),
 * with at most `max` traits, in the order traits are listed above.
 */
export function describeDifferences(
  variants: Pick<Variant, 'html' | 'status'>[],
  elementId?: ElementId | null,
  max = 3,
): string[] {
  const ready = variants.map((v) => v.status === 'ready' && !!v.html)
  const traits = variants.map((v, i) =>
    ready[i] ? (elementId ? elementTraits(v.html, elementId) : pageTraits(v.html)) : null,
  )
  const live = traits.filter((t): t is Traits => !!t)
  if (live.length < 2) return variants.map(() => '')
  const keys = Object.keys(live[0]!)
  const varying = keys.filter((k) => new Set(live.map((t) => t[k] ?? '')).size > 1)
  const shared = (k: string, value: string | null) =>
    live.filter((t) => (t[k] ?? '') === (value ?? '')).length
  return traits.map((t) => {
    if (!t) return ''
    const values = (keys: string[]) =>
      keys
        .map((k) => t[k])
        .filter((x): x is string => !!x)
        .slice(0, max)
        .join(' · ')
    // Prefer what this option has that at most half the others share; an
    // option with nothing of its own falls back to every trait that varies.
    const own = varying.filter((k) => shared(k, t[k] ?? null) <= Math.floor(live.length / 2))
    return values(own) || values(varying)
  })
}

/** Where a streaming option is, for its badge (Figma frame 4.3). */
export function streamStage(
  v: Pick<Variant, 'status' | 'html' | 'planned'>,
): { label: string; percent: number } | null {
  if (v.status === 'pending')
    return { label: v.planned ? 'Waiting for the first code' : 'Planning directions', percent: 0 }
  if (v.status !== 'streaming') return null
  const percent = Math.min(95, Math.round((v.html.length / 8000) * 100))
  return { label: v.html.length < 1500 ? 'Laying out' : 'Writing copy', percent }
}
