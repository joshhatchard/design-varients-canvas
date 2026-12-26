import { PICKER_OPTIONS } from './templates'

/**
 * Three working takes on "pick one of three options", one per pattern in
 * MICROFLOW_PATTERNS order. The offline mock provider answers microflow runs
 * with these so tests and the web demo see real, clickable alternatives.
 */
export interface MicroflowWay {
  name: string
  rationale: string
  html: string
}

const panels = (attr: string) =>
  PICKER_OPTIONS.map(
    (o, i) =>
      `<article data-dv-state="${i ? 'inactive' : 'active'}" class="hidden h-full flex-col gap-3 rounded-lg border border-border bg-surface p-4 ${attr}">
      ${o.body}
    </article>`,
  ).join('\n    ')

const HOVER = `<main class="relative flex min-h-screen flex-col bg-background font-sans text-foreground">
  <header class="flex items-center justify-between border-b border-border px-5 py-3"><span class="text-sm font-semibold">Pricing</span><span class="text-xs text-muted-foreground">Hover to preview, click to pin</span></header>
  <div data-dv-name="options" class="flex-1 p-5">
    ${panels('data-[dv-state=active]:flex')}
  </div>
  <div class="flex gap-2 border-t border-border px-5 py-3">
    ${PICKER_OPTIONS.map(
      (o) => `<div class="group flex-1">
      <button type="button" data-dv-action="select:options" class="w-full rounded-md border border-border px-2 py-2 text-left text-xs transition-colors hover:border-primary data-[dv-state=active]:border-primary data-[dv-state=active]:bg-muted"><span class="font-semibold">${o.letter}</span> ${o.label}</button>
      <div class="pointer-events-none absolute inset-x-5 top-14 bottom-20 hidden flex-col gap-3 rounded-lg border border-primary bg-background p-4 shadow-lg group-hover:flex">
        ${o.body}
      </div>
    </div>`,
    ).join('\n    ')}
  </div>
</main>`

const TABS = `<main class="flex min-h-screen flex-col bg-background font-sans text-foreground">
  <header class="flex items-center justify-between border-b border-border px-5 py-3"><span class="text-sm font-semibold">Pricing</span><span class="text-xs text-muted-foreground">3 variants</span></header>
  <div data-dv-name="options" class="flex-1 p-5">
    ${panels('data-[dv-state=active]:flex')}
  </div>
  <nav aria-label="Variants" class="flex items-center gap-1.5 border-t border-border px-5 py-3">
    ${PICKER_OPTIONS.map(
      (o) =>
        `<button type="button" data-dv-action="select:options" class="flex-1 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted data-[dv-state=active]:bg-primary data-[dv-state=active]:text-primary-foreground"><span class="font-semibold">${o.letter}</span> ${o.label}</button>`,
    ).join('\n    ')}
  </nav>
</main>`

const CAROUSEL = `<main class="flex min-h-screen flex-col bg-background font-sans text-foreground">
  <header class="flex items-center justify-between border-b border-border px-5 py-3"><span class="text-sm font-semibold">Pricing</span><span class="text-xs text-muted-foreground">One at a time</span></header>
  <div class="flex flex-1 items-stretch gap-2 p-5">
    <button type="button" aria-label="Previous" data-dv-action="prev:slides" class="flex w-9 items-center justify-center rounded-md border border-border hover:bg-muted"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
    <div data-dv-name="slides" class="flex-1">
      ${panels('data-[dv-state=active]:flex')}
    </div>
    <button type="button" aria-label="Next" data-dv-action="next:slides" class="flex w-9 items-center justify-center rounded-md border border-border hover:bg-muted"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
  </div>
  <div class="flex items-center justify-center gap-2 pb-4">
    ${PICKER_OPTIONS.map(
      (o) =>
        `<button type="button" aria-label="Variant ${o.letter}" data-dv-action="select:slides" class="size-2.5 rounded-full bg-muted transition-colors data-[dv-state=active]:bg-primary"></button>`,
    ).join('')}
  </div>
</main>`

export const MOCK_MICROFLOW_WAYS: MicroflowWay[] = [
  {
    name: 'Hover overlay',
    rationale: 'Hovering a thumbnail covers the page with a big preview; click to pin it.',
    html: HOVER,
  },
  {
    name: 'Bottom tabs',
    rationale: 'Tabs along the bottom swap the page in place, one click each.',
    html: TABS,
  },
  {
    name: 'Carousel',
    rationale: 'One option at a time, stepped with arrows and dots.',
    html: CAROUSEL,
  },
]
