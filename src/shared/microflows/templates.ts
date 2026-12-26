/**
 * Starter microflows: small, working mini prototypes in design-system token
 * classes, offered when a microflow frame is created. Each one is HTML (every
 * element present up front, so Edit mode shows and edits all of it) plus a
 * vanilla-JS prototype script (prototype.ts) that runs in the sandboxed
 * prototype frame in Play mode. Scripts find their elements by `data-part`
 * hooks, never by text or classes, so editing text or styles keeps them working.
 *
 * "Variant: variants picker" recreates Variant's own variants picker (options
 * flipped with tabs along the bottom), so the app's own UI can be explored
 * with "Try 3 ways" like any other interaction.
 *
 * Scripts are written without template literals or `${` so they sit inside
 * these TS template strings as they are.
 */

export interface MicroflowTemplate {
  id: string
  name: string
  description: string
  html: string
  /** The prototype script (vanilla JS) that makes it play. */
  script: string
}

/** The three pricing-page options the picker flips between (shared with the mock's ways). */
export const PICKER_OPTIONS = [
  {
    letter: 'A',
    label: 'Bold hero',
    body: `<span class="text-xs font-medium text-muted-foreground">Variant A · Bold hero</span>
      <h2 class="font-display text-2xl font-bold tracking-[var(--tracking-heading)]">Plans that grow with you</h2>
      <p class="text-sm text-muted-foreground">Start free, upgrade when your team does. No card needed.</p>
      <div class="mt-auto flex gap-2"><span class="rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground">Start free</span><span class="rounded-md border border-border px-3 py-2 text-xs">Compare plans</span></div>`,
  },
  {
    letter: 'B',
    label: 'Three plans',
    body: `<span class="text-xs font-medium text-muted-foreground">Variant B · Three plans</span>
      <div class="grid flex-1 grid-cols-3 gap-2">
        <div class="rounded-md bg-background p-2.5"><p class="text-xs text-muted-foreground">Starter</p><p class="font-display text-lg font-bold">$0</p></div>
        <div class="rounded-md bg-primary p-2.5 text-primary-foreground"><p class="text-xs">Team</p><p class="font-display text-lg font-bold">$12</p></div>
        <div class="rounded-md bg-background p-2.5"><p class="text-xs text-muted-foreground">Scale</p><p class="font-display text-lg font-bold">$29</p></div>
      </div>`,
  },
  {
    letter: 'C',
    label: 'Comparison',
    body: `<span class="text-xs font-medium text-muted-foreground">Variant C · Comparison</span>
      <ul class="flex flex-1 flex-col divide-y divide-border text-sm">
        <li class="flex justify-between py-1.5"><span>Projects</span><span class="text-muted-foreground">3 · Unlimited</span></li>
        <li class="flex justify-between py-1.5"><span>Editors</span><span class="text-muted-foreground">1 · 10 · 50</span></li>
        <li class="flex justify-between py-1.5"><span>Version history</span><span class="text-muted-foreground">7 days · Forever</span></li>
      </ul>`,
  },
]

/** Panels stacked in one place that cross-fade (and drift a little) as the active one changes. */
export const fadePanel = (body: string, i: number) =>
  `<article data-part="panel" data-state="${i ? 'inactive' : 'active'}" class="pointer-events-none absolute inset-5 flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 opacity-0 translate-y-2 transition-all duration-300 ease-out data-[state=active]:pointer-events-auto data-[state=active]:translate-y-0 data-[state=active]:opacity-100 motion-reduce:transition-none">
      ${body}
    </article>`

/**
 * Tabs with a sliding indicator and cross-fading panels: shared by the
 * variants picker template and the mock's "Bottom tabs" way.
 */
export const TABS_SCRIPT = `const root = document.querySelector('[data-part="root"]')
const tabs = Array.from(root.querySelectorAll('[data-part="tab"]'))
const panels = Array.from(root.querySelectorAll('[data-part="panel"]'))
const indicator = root.querySelector('[data-part="indicator"]')
let index = 0

function place() {
  const tab = tabs[index]
  if (!tab || !indicator) return
  indicator.style.left = tab.offsetLeft + 'px'
  indicator.style.width = tab.offsetWidth + 'px'
}

function select(i) {
  index = (i + tabs.length) % tabs.length
  root.dataset.activeIndex = String(index)
  tabs.forEach(function (t, j) {
    t.dataset.state = j === index ? 'active' : 'inactive'
    t.setAttribute('aria-selected', String(j === index))
    t.tabIndex = j === index ? 0 : -1
  })
  panels.forEach(function (p, j) {
    p.dataset.state = j === index ? 'active' : 'inactive'
  })
  place()
}

tabs.forEach(function (t, i) {
  t.addEventListener('click', function () { select(i) })
  t.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    select(index + (e.key === 'ArrowRight' ? 1 : -1))
    tabs[index].focus()
  })
})

// Tailwind compiles after the script runs; keep the indicator under its tab as sizes settle.
if (window.ResizeObserver) {
  const ro = new ResizeObserver(place)
  tabs.forEach(function (t) { ro.observe(t) })
}
window.addEventListener('load', place)
select(0)`

const pickerTab = (letter: string, label: string, i: number) =>
  `<button type="button" role="tab" data-part="tab" data-state="${i ? 'inactive' : 'active'}" class="relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors duration-300 hover:text-foreground data-[state=active]:text-primary-foreground"><span class="font-semibold">${letter}</span> ${label}</button>`

const VARIANTS_PICKER = `<main data-part="root" data-active-index="0" class="flex min-h-screen flex-col bg-background font-sans text-foreground">
  <header class="flex items-center justify-between border-b border-border px-5 py-3">
    <div class="flex items-center gap-2"><span class="text-sm font-semibold">Pricing</span><span class="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">3 variants</span></div>
    <span class="text-xs text-muted-foreground">Pick one to replace the page</span>
  </header>
  <div class="relative flex-1">
    ${PICKER_OPTIONS.map((o, i) => fadePanel(o.body, i)).join('\n    ')}
    <div data-part="toast" data-state="hidden" role="status" class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 translate-y-2 rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background opacity-0 shadow-lg transition-all duration-300 ease-out data-[state=shown]:translate-y-0 data-[state=shown]:opacity-100 motion-reduce:transition-none">Picked. The page now uses this variant.</div>
  </div>
  <nav aria-label="Variants" class="flex items-center gap-3 border-t border-border px-5 py-3">
    <div role="tablist" class="relative flex flex-1 items-center gap-1.5">
      <span data-part="indicator" aria-hidden="true" style="width: calc((100% - 0.75rem) / 3)" class="absolute inset-y-0 left-0 rounded-md bg-primary shadow-sm transition-all duration-300 ease-out motion-reduce:transition-none"></span>
      ${PICKER_OPTIONS.map((o, i) => pickerTab(o.letter, o.label, i)).join('\n      ')}
    </div>
    <button type="button" data-part="pick" class="rounded-md border border-border px-3 py-1.5 text-xs font-medium transition-transform hover:bg-muted active:scale-95">Pick</button>
  </nav>
</main>`

const VARIANTS_PICKER_SCRIPT = `${TABS_SCRIPT}

// Pick: a press, then a confirmation that slides up and fades away.
const toast = root.querySelector('[data-part="toast"]')
let hideTimer = 0
root.querySelector('[data-part="pick"]').addEventListener('click', function () {
  clearTimeout(hideTimer)
  toast.dataset.state = 'shown'
  hideTimer = setTimeout(function () { toast.dataset.state = 'hidden' }, 1600)
})
document.addEventListener('keydown', function (e) {
  if (e.key === '1' || e.key === '2' || e.key === '3') select(Number(e.key) - 1)
})`

const CARDS = [
  {
    seed: 'lamp',
    name: 'Arc lamp',
    price: '$89',
    alt: 'Brass arc desk lamp',
    detail: 'Brushed brass, dimmable, 2 m fabric cord.',
  },
  {
    seed: 'chair',
    name: 'Lounge chair',
    price: '$420',
    alt: 'Oak lounge chair with linen cushion',
    detail: 'Solid oak frame, washable linen cushion.',
  },
  {
    seed: 'vase',
    name: 'Stone vase',
    price: '$36',
    alt: 'Speckled stone vase with dried grass',
    detail: 'Hand-thrown stoneware with a speckled glaze.',
  },
]

const card = (c: (typeof CARDS)[number], i: number) =>
  `<li data-part="card" class="group flex flex-col rounded-lg border border-border bg-surface p-2 transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-lg motion-reduce:transition-none">
      <div class="overflow-hidden rounded-md"><img src="https://picsum.photos/seed/${c.seed}/240/200" alt="${c.alt}" class="h-24 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"></div>
      <p class="mt-2 text-sm font-medium">${c.name}</p>
      <p class="text-xs text-muted-foreground">${c.price}</p>
      <button type="button" data-part="open" data-index="${i}" class="mt-2 translate-y-1 rounded-md bg-primary py-1.5 text-xs font-medium text-primary-foreground opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 focus:translate-y-0 focus:opacity-100">Quick look</button>
    </li>`

const quickLook = (c: (typeof CARDS)[number], i: number) =>
  `<div role="dialog" aria-label="Quick look: ${c.name}" data-part="dialog" data-index="${i}" class="absolute inset-x-6 top-1/2 hidden -translate-y-1/2 gap-4 rounded-xl bg-background p-4 shadow-lg data-[state=open]:flex">
      <img src="https://picsum.photos/seed/${c.seed}/240/240" alt="${c.alt}" class="size-28 rounded-md object-cover">
      <div class="flex flex-1 flex-col gap-1">
        <p class="font-display text-lg font-semibold">${c.name}</p>
        <p class="text-sm text-muted-foreground">${c.detail}</p>
        <div class="mt-auto flex gap-2"><button type="button" data-part="add" class="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-transform active:scale-95">Add to cart · ${c.price}</button><button type="button" data-part="close" class="rounded-md border border-border px-3 py-1.5 text-xs">Close</button></div>
      </div>
    </div>`

const CARD_HOVER = `<main data-part="root" class="relative min-h-screen overflow-hidden bg-background p-5 font-sans text-foreground">
  <h2 class="font-display text-lg font-semibold">New arrivals</h2>
  <p class="text-sm text-muted-foreground">Hover a card, then open a quick look.</p>
  <ul class="mt-4 grid grid-cols-3 gap-3">
    ${CARDS.map(card).join('\n    ')}
  </ul>
  <div data-part="backdrop" data-state="closed" class="pointer-events-none absolute inset-0 bg-foreground/40 opacity-0 transition-opacity duration-300 data-[state=open]:pointer-events-auto data-[state=open]:opacity-100 motion-reduce:transition-none"></div>
  ${CARDS.map(quickLook).join('\n  ')}
</main>`

const CARD_HOVER_SCRIPT = `const root = document.querySelector('[data-part="root"]')
const backdrop = root.querySelector('[data-part="backdrop"]')
const dialogs = Array.from(root.querySelectorAll('[data-part="dialog"]'))
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
let open = null
let from = null

// The quick look grows out of the card it was opened from (FLIP with the Web Animations API).
function grow(dialog, rect, reverse) {
  if (reduce || !rect || !dialog.animate) return Promise.resolve()
  const to = dialog.getBoundingClientRect()
  const dx = rect.left + rect.width / 2 - (to.left + to.width / 2)
  const dy = rect.top + rect.height / 2 - (to.top + to.height / 2)
  const s = Math.max(0.2, rect.width / to.width)
  const frames = [
    { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + s + ')', opacity: 0 },
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
  ]
  if (reverse) frames.reverse()
  return dialog.animate(frames, { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }).finished
}

function show(i, card) {
  if (open) return
  open = dialogs[i]
  from = card ? card.getBoundingClientRect() : null
  open.dataset.state = 'open'
  backdrop.dataset.state = 'open'
  grow(open, from, false)
  const close = open.querySelector('[data-part="close"]')
  if (close) close.focus()
}

function hide() {
  if (!open) return
  const d = open
  open = null
  backdrop.dataset.state = 'closed'
  grow(d, from, true).then(function () { d.dataset.state = 'closed' })
}

root.querySelectorAll('[data-part="open"]').forEach(function (b) {
  b.addEventListener('click', function () {
    show(Number(b.dataset.index) || 0, b.closest('[data-part="card"]'))
  })
})
root.querySelectorAll('[data-part="close"]').forEach(function (b) { b.addEventListener('click', hide) })
root.querySelectorAll('[data-part="add"]').forEach(function (b) {
  b.addEventListener('click', function () {
    if (b.animate && !reduce) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 260 })
  })
})
backdrop.addEventListener('click', hide)
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide() })`

const STEPS = [
  ['Describe a page', 'Say what it needs in a sentence. Variant drafts three directions.'],
  ['Pick and refine', 'Keep the one you like, then tweak any element by asking.'],
  ['Export the code', 'Take clean HTML or React with your tokens to production.'],
]

const ONBOARDING = `<main data-part="root" data-active-index="0" class="flex min-h-screen flex-col bg-background p-5 font-sans text-foreground">
  <div class="h-1 overflow-hidden rounded-full bg-muted"><div data-part="progress" class="h-full w-1/3 rounded-full bg-primary transition-all duration-500 ease-out motion-reduce:transition-none"></div></div>
  <div data-part="viewport" class="mt-4 flex-1 cursor-grab touch-none select-none overflow-hidden rounded-xl active:cursor-grabbing">
    <div data-part="track" class="flex h-full transition-transform duration-500 ease-out motion-reduce:transition-none">
      ${STEPS.map(
        ([title, text], i) =>
          `<section data-part="step" class="flex h-full w-full shrink-0 flex-col justify-center gap-2 rounded-xl bg-surface p-6">
        <span class="text-xs font-medium text-muted-foreground">Step ${i + 1} of ${STEPS.length}</span>
        <h2 class="font-display text-2xl font-bold">${title}</h2>
        <p class="text-sm text-muted-foreground">${text}</p>
      </section>`,
      ).join('\n      ')}
    </div>
  </div>
  <div class="mt-4 flex items-center justify-between">
    <button type="button" data-part="back" class="rounded-md border border-border px-3 py-1.5 text-sm transition-opacity disabled:opacity-40">Back</button>
    <div class="flex gap-1.5">
      ${STEPS.map(
        (_, i) =>
          `<button type="button" aria-label="Step ${i + 1}" data-part="dot" data-state="${i ? 'inactive' : 'active'}" class="h-2.5 w-2.5 rounded-full bg-muted transition-all duration-300 data-[state=active]:w-6 data-[state=active]:bg-primary"></button>`,
      ).join('')}
    </div>
    <button type="button" data-part="next" class="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-transform active:scale-95"><span data-part="next-label">Next</span><span data-part="done-label" hidden>Get started</span></button>
  </div>
</main>`

const ONBOARDING_SCRIPT = `const root = document.querySelector('[data-part="root"]')
const viewport = root.querySelector('[data-part="viewport"]')
const track = root.querySelector('[data-part="track"]')
const steps = Array.from(root.querySelectorAll('[data-part="step"]'))
const dots = Array.from(root.querySelectorAll('[data-part="dot"]'))
const back = root.querySelector('[data-part="back"]')
const progress = root.querySelector('[data-part="progress"]')
const nextLabel = root.querySelector('[data-part="next-label"]')
const doneLabel = root.querySelector('[data-part="done-label"]')
let index = 0
let drag = null

function render(dx) {
  track.style.transform = 'translateX(calc(' + (-index * 100) + '% + ' + (dx || 0) + 'px))'
}

function go(i) {
  index = Math.max(0, Math.min(steps.length - 1, i))
  root.dataset.activeIndex = String(index)
  dots.forEach(function (d, j) { d.dataset.state = j === index ? 'active' : 'inactive' })
  steps.forEach(function (s, j) { s.setAttribute('aria-hidden', String(j !== index)) })
  back.disabled = index === 0
  progress.style.width = ((index + 1) / steps.length) * 100 + '%'
  const last = index === steps.length - 1
  nextLabel.hidden = last
  doneLabel.hidden = !last
  track.style.transitionDuration = ''
  render(0)
}

back.addEventListener('click', function () { go(index - 1) })
root.querySelector('[data-part="next"]').addEventListener('click', function () {
  go(index === steps.length - 1 ? 0 : index + 1)
})
dots.forEach(function (d, j) { d.addEventListener('click', function () { go(j) }) })

// Swipe between steps: follow the pointer, then snap.
viewport.addEventListener('pointerdown', function (e) {
  drag = { id: e.pointerId, x: e.clientX, dx: 0 }
  viewport.setPointerCapture(e.pointerId)
  track.style.transitionDuration = '0ms'
})
viewport.addEventListener('pointermove', function (e) {
  if (!drag || e.pointerId !== drag.id) return
  drag.dx = e.clientX - drag.x
  const atEdge = (index === 0 && drag.dx > 0) || (index === steps.length - 1 && drag.dx < 0)
  render(atEdge ? drag.dx / 3 : drag.dx)
})
function end(e) {
  if (!drag || e.pointerId !== drag.id) return
  const dx = drag.dx
  drag = null
  const far = Math.abs(dx) > viewport.clientWidth * 0.18
  go(far ? index + (dx < 0 ? 1 : -1) : index)
}
viewport.addEventListener('pointerup', end)
viewport.addEventListener('pointercancel', end)
go(0)`

export const MICROFLOW_TEMPLATES: MicroflowTemplate[] = [
  {
    id: 'variants-picker',
    name: 'Variant: variants picker',
    description: 'Variant’s own picker: three options with sliding tabs along the bottom.',
    html: VARIANTS_PICKER,
    script: VARIANTS_PICKER_SCRIPT,
  },
  {
    id: 'card-hover',
    name: 'Card hover preview',
    description: 'Cards lift on hover; a quick look grows out of the card.',
    html: CARD_HOVER,
    script: CARD_HOVER_SCRIPT,
  },
  {
    id: 'onboarding-steps',
    name: 'Onboarding steps',
    description: 'Three steps to swipe through, with progress, back and next.',
    html: ONBOARDING,
    script: ONBOARDING_SCRIPT,
  },
]

export function getMicroflowTemplate(id: string): MicroflowTemplate | undefined {
  return MICROFLOW_TEMPLATES.find((t) => t.id === id)
}

/**
 * Interaction patterns "Try 3 ways" asks for, in order: one per option. The
 * first three are the ones people reach for most when comparing options.
 */
export const MICROFLOW_PATTERNS = [
  {
    name: 'Hover overlay',
    idea: 'small thumbnails; hovering one smoothly grows a large preview that covers the main area (opacity and scale transition), moving away hides it, clicking pins that option',
  },
  {
    name: 'Bottom tabs',
    idea: 'options as tabs along the bottom with an indicator that slides under the active tab; the main area cross-fades to the chosen option; arrow keys move between tabs',
  },
  {
    name: 'Carousel',
    idea: 'one option at a time on a track you can drag or swipe with the pointer (it follows the finger, then snaps with an animation), plus previous/next arrows and dots that show and jump to the position',
  },
  {
    name: 'Popover menu',
    idea: 'a compact trigger that opens a small menu over the content with a quick scale-and-fade; choosing an item swaps the content and closes the menu; Escape or a click outside closes it',
  },
  {
    name: 'Accordion stack',
    idea: 'options stacked as rows; opening one expands its detail in place with an animated height while the others collapse',
  },
  {
    name: 'Side drawer',
    idea: 'a drawer slides in from the edge with the options (it can be dragged closed), the main area dims and stays visible behind it',
  },
  {
    name: 'Segmented control',
    idea: 'a compact segmented control at the top with a sliding thumb; the content below slides in the direction of the change',
  },
  {
    name: 'Stepper',
    idea: 'a guided sequence with numbered steps and an animated progress line, back and next, each step sliding in',
  },
]
