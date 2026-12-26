import { PICKER_OPTIONS, TABS_SCRIPT, fadePanel } from './templates'

/**
 * Three working mini prototypes of "pick one of three options", one per
 * pattern in MICROFLOW_PATTERNS order. The offline mock provider answers
 * microflow runs with these (html plus a ```js prototype script), so tests and
 * the web demo get real, playable alternatives: hover, sliding tabs, and a
 * carousel you can drag.
 *
 * Each sets `data-active-index` on its root as the chosen option changes, which
 * e2e tests read. Scripts avoid template literals so they sit in TS strings.
 */
export interface MicroflowWay {
  name: string
  rationale: string
  html: string
  script: string
}

const header = (hint: string) =>
  `<header class="flex items-center justify-between border-b border-border px-5 py-3"><span class="text-sm font-semibold">Pricing</span><span class="text-xs text-muted-foreground">${hint}</span></header>`

// ── (a) Hover overlay ────────────────────────────────────────────────────────

const HOVER = `<main data-part="root" data-active-index="0" class="relative flex min-h-screen flex-col bg-background font-sans text-foreground">
  ${header('Hover to preview, click to pin')}
  <div class="relative flex-1">
    ${PICKER_OPTIONS.map((o, i) => fadePanel(o.body, i)).join('\n    ')}
    ${PICKER_OPTIONS.map(
      (o) =>
        `<div data-part="preview" data-state="closed" class="pointer-events-none absolute inset-2 z-10 flex origin-bottom scale-90 flex-col gap-3 rounded-xl border border-primary bg-background p-5 opacity-0 shadow-lg transition-all duration-300 ease-out data-[state=open]:scale-100 data-[state=open]:opacity-100 motion-reduce:transition-none">
      ${o.body}
    </div>`,
    ).join('\n    ')}
  </div>
  <div class="flex gap-2 border-t border-border px-5 py-3">
    ${PICKER_OPTIONS.map(
      (o, i) =>
        `<button type="button" data-part="thumb" data-state="${i ? 'inactive' : 'active'}" class="flex-1 rounded-md border border-border px-2 py-2 text-left text-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:shadow-md data-[state=active]:border-primary data-[state=active]:bg-muted motion-reduce:transition-none"><span class="font-semibold">${o.letter}</span> ${o.label}</button>`,
    ).join('\n    ')}
  </div>
</main>`

const HOVER_SCRIPT = `const root = document.querySelector('[data-part="root"]')
const thumbs = Array.from(root.querySelectorAll('[data-part="thumb"]'))
const panels = Array.from(root.querySelectorAll('[data-part="panel"]'))
const previews = Array.from(root.querySelectorAll('[data-part="preview"]'))
let leaveTimer = 0

// Hovering (or focusing) a thumbnail grows its preview over the page.
function preview(i) {
  clearTimeout(leaveTimer)
  previews.forEach(function (p, j) { p.dataset.state = j === i ? 'open' : 'closed' })
}

// A click pins that option as the page.
function pin(i) {
  root.dataset.activeIndex = String(i)
  panels.forEach(function (p, j) { p.dataset.state = j === i ? 'active' : 'inactive' })
  thumbs.forEach(function (t, j) {
    t.dataset.state = j === i ? 'active' : 'inactive'
    t.setAttribute('aria-pressed', String(j === i))
  })
}

thumbs.forEach(function (t, i) {
  t.addEventListener('pointerenter', function () { preview(i) })
  t.addEventListener('focus', function () { preview(i) })
  t.addEventListener('pointerleave', function () {
    leaveTimer = setTimeout(function () { preview(-1) }, 120)
  })
  t.addEventListener('blur', function () { preview(-1) })
  t.addEventListener('click', function () {
    pin(i)
    preview(-1)
  })
})
pin(0)`

// ── (b) Bottom tabs ──────────────────────────────────────────────────────────

const TABS = `<main data-part="root" data-active-index="0" class="flex min-h-screen flex-col bg-background font-sans text-foreground">
  ${header('3 variants')}
  <div class="relative flex-1">
    ${PICKER_OPTIONS.map((o, i) => fadePanel(o.body, i)).join('\n    ')}
  </div>
  <nav aria-label="Variants" class="border-t border-border px-5 py-3">
    <div role="tablist" class="relative flex items-center gap-1.5">
      <span data-part="indicator" aria-hidden="true" style="width: calc((100% - 0.75rem) / 3)" class="absolute inset-y-0 left-0 rounded-md bg-primary transition-all duration-300 ease-out motion-reduce:transition-none"></span>
      ${PICKER_OPTIONS.map(
        (o, i) =>
          `<button type="button" role="tab" data-part="tab" data-state="${i ? 'inactive' : 'active'}" class="relative z-10 flex-1 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors duration-300 hover:text-foreground data-[state=active]:text-primary-foreground"><span class="font-semibold">${o.letter}</span> ${o.label}</button>`,
      ).join('\n      ')}
    </div>
  </nav>
</main>`

// ── (c) Carousel ─────────────────────────────────────────────────────────────

const chevron = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="${d}"/></svg>`

const CAROUSEL = `<main data-part="root" data-active-index="0" class="flex min-h-screen flex-col bg-background font-sans text-foreground">
  ${header('Drag, swipe or use the arrows')}
  <div class="flex flex-1 items-stretch gap-2 p-5">
    <button type="button" aria-label="Previous" data-part="prev" class="flex w-9 shrink-0 items-center justify-center rounded-md border border-border transition-colors hover:bg-muted active:scale-95">${chevron('m15 18-6-6 6-6')}</button>
    <div data-part="viewport" aria-roledescription="carousel" class="relative flex-1 cursor-grab touch-none select-none overflow-hidden rounded-lg active:cursor-grabbing">
      <div data-part="track" class="flex h-full transition-transform duration-300 ease-out motion-reduce:transition-none">
        ${PICKER_OPTIONS.map(
          (o) =>
            `<article data-part="slide" aria-roledescription="slide" class="flex h-full w-full shrink-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4">
          ${o.body}
        </article>`,
        ).join('\n        ')}
      </div>
    </div>
    <button type="button" aria-label="Next" data-part="next" class="flex w-9 shrink-0 items-center justify-center rounded-md border border-border transition-colors hover:bg-muted active:scale-95">${chevron('m9 18 6-6-6-6')}</button>
  </div>
  <div class="flex items-center justify-center gap-2 pb-4">
    ${PICKER_OPTIONS.map(
      (o, i) =>
        `<button type="button" aria-label="Variant ${o.letter}" data-part="dot" data-state="${i ? 'inactive' : 'active'}" class="h-2.5 w-2.5 rounded-full bg-muted transition-all duration-300 data-[state=active]:w-6 data-[state=active]:bg-primary motion-reduce:transition-none"></button>`,
    ).join('')}
  </div>
</main>`

const CAROUSEL_SCRIPT = `const root = document.querySelector('[data-part="root"]')
const viewport = root.querySelector('[data-part="viewport"]')
const track = root.querySelector('[data-part="track"]')
const slides = Array.from(root.querySelectorAll('[data-part="slide"]'))
const dots = Array.from(root.querySelectorAll('[data-part="dot"]'))
const last = slides.length - 1
let index = 0
let drag = null

// Slide i sits at -i * 100% of the track; while dragging, follow the pointer.
function render(dx) {
  track.style.transform = 'translateX(calc(' + (-index * 100) + '% + ' + (dx || 0) + 'px))'
}

function go(i, wrap) {
  index = wrap ? (i + slides.length) % slides.length : Math.max(0, Math.min(last, i))
  root.dataset.activeIndex = String(index)
  slides.forEach(function (s, j) { s.setAttribute('aria-hidden', String(j !== index)) })
  dots.forEach(function (d, j) {
    d.dataset.state = j === index ? 'active' : 'inactive'
    d.setAttribute('aria-current', String(j === index))
  })
  track.style.transitionDuration = ''
  render(0)
}

root.querySelector('[data-part="prev"]').addEventListener('click', function () { go(index - 1, true) })
root.querySelector('[data-part="next"]').addEventListener('click', function () { go(index + 1, true) })
dots.forEach(function (d, j) { d.addEventListener('click', function () { go(j) }) })

viewport.addEventListener('pointerdown', function (e) {
  drag = { id: e.pointerId, x: e.clientX, dx: 0 }
  viewport.setPointerCapture(e.pointerId)
  track.style.transitionDuration = '0ms'
})
viewport.addEventListener('pointermove', function (e) {
  if (!drag || e.pointerId !== drag.id) return
  drag.dx = e.clientX - drag.x
  // Rubber-band past the first and last slide.
  const pastEnd = (index === 0 && drag.dx > 0) || (index === last && drag.dx < 0)
  render(pastEnd ? drag.dx / 3 : drag.dx)
})
function release(e) {
  if (!drag || e.pointerId !== drag.id) return
  const dx = drag.dx
  drag = null
  // A short flick or a drag past a fifth of the width moves one slide; otherwise snap back.
  const far = Math.abs(dx) > Math.max(24, viewport.clientWidth * 0.2)
  go(far ? index + (dx < 0 ? 1 : -1) : index)
}
viewport.addEventListener('pointerup', release)
viewport.addEventListener('pointercancel', release)
document.addEventListener('keydown', function (e) {
  if (e.key === 'ArrowRight') go(index + 1, true)
  if (e.key === 'ArrowLeft') go(index - 1, true)
})
go(0)`

export const MOCK_MICROFLOW_WAYS: MicroflowWay[] = [
  {
    name: 'Hover overlay',
    rationale: 'Hovering a thumbnail grows a big preview over the page; click to pin that option.',
    html: HOVER,
    script: HOVER_SCRIPT,
  },
  {
    name: 'Bottom tabs',
    rationale: 'Tabs along the bottom with a sliding indicator; the page cross-fades in place.',
    html: TABS,
    script: TABS_SCRIPT,
  },
  {
    name: 'Carousel',
    rationale: 'One option at a time: drag or swipe the card, it snaps; arrows and dots too.',
    html: CAROUSEL,
    script: CAROUSEL_SCRIPT,
  },
]

/** A way as the model is asked to answer: the screen block, then the ```js prototype. */
export function mockWayAnswer(w: MicroflowWay, name = w.name): string {
  return `<screen name="${name}" rationale="${w.rationale}">${w.html}</screen>\n\n\`\`\`js\n${w.script}\n\`\`\``
}
