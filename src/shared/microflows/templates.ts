/**
 * Starter microflows: small, working interactions in design-system token
 * classes, offered when a microflow frame is created. Each one uses only the
 * declarative vocabulary (vocabulary.ts), so it runs in the sandboxed frame.
 *
 * "Variant: variants picker" recreates Variant's own variants picker (options
 * flipped with tabs along the bottom), so the app's own UI can be explored
 * with "Try 3 ways" like any other interaction.
 */

export interface MicroflowTemplate {
  id: string
  name: string
  description: string
  html: string
}

const tab = (letter: string, label: string, active: boolean) =>
  `<button type="button" data-dv-action="select:options" data-dv-state="${active ? 'active' : 'inactive'}" class="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted data-[dv-state=active]:bg-primary data-[dv-state=active]:text-primary-foreground"><span class="font-semibold">${letter}</span> ${label}</button>`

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

const optionPanel = (body: string, active: boolean) =>
  `<article data-dv-state="${active ? 'active' : 'inactive'}" class="hidden h-full flex-col gap-3 rounded-lg border border-border bg-surface p-4 data-[dv-state=active]:flex">
      ${body}
    </article>`

const VARIANTS_PICKER = `<main class="flex min-h-screen flex-col bg-background font-sans text-foreground">
  <header class="flex items-center justify-between border-b border-border px-5 py-3">
    <div class="flex items-center gap-2"><span class="text-sm font-semibold">Pricing</span><span class="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">3 variants</span></div>
    <span class="text-xs text-muted-foreground">Pick one to replace the page</span>
  </header>
  <div data-dv-name="options" class="flex-1 p-5">
    ${PICKER_OPTIONS.map((o, i) => optionPanel(o.body, i === 0)).join('\n    ')}
  </div>
  <nav aria-label="Variants" class="flex items-center gap-1.5 border-t border-border px-5 py-3">
    ${PICKER_OPTIONS.map((o, i) => tab(o.letter, o.label, i === 0)).join('\n    ')}
    <button type="button" class="ml-auto rounded-md border border-border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted">Pick</button>
  </nav>
</main>`

const card = (seed: string, name: string, price: string, alt: string) =>
  `<li class="group flex flex-col rounded-lg border border-border bg-surface p-2 transition-shadow hover:shadow-md">
      <div class="overflow-hidden rounded-md"><img src="https://picsum.photos/seed/${seed}/240/200" alt="${alt}" class="h-24 w-full object-cover transition-transform duration-300 group-hover:scale-105"></div>
      <p class="mt-2 text-sm font-medium">${name}</p>
      <p class="text-xs text-muted-foreground">${price}</p>
      <button type="button" data-dv-action="show:quick-look" class="mt-2 rounded-md bg-primary py-1.5 text-xs font-medium text-primary-foreground opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100">Quick look</button>
    </li>`

const CARD_HOVER = `<main class="relative min-h-screen bg-background p-5 font-sans text-foreground">
  <h2 class="font-display text-lg font-semibold">New arrivals</h2>
  <p class="text-sm text-muted-foreground">Hover a card, then open a quick look.</p>
  <ul class="mt-4 grid grid-cols-3 gap-3">
    ${card('lamp', 'Arc lamp', '$89', 'Brass arc desk lamp')}
    ${card('chair', 'Lounge chair', '$420', 'Oak lounge chair with linen cushion')}
    ${card('vase', 'Stone vase', '$36', 'Speckled stone vase with dried grass')}
  </ul>
  <div data-dv-name="quick-look" data-dv-state="closed" class="absolute inset-0 hidden items-center justify-center bg-foreground/40 p-6 data-[dv-state=open]:flex">
    <div role="dialog" aria-label="Quick look" class="flex w-full gap-4 rounded-xl bg-background p-4 shadow-lg">
      <img src="https://picsum.photos/seed/lamp/240/240" alt="Brass arc desk lamp" class="size-28 rounded-md object-cover">
      <div class="flex flex-1 flex-col gap-1">
        <p class="font-display text-lg font-semibold">Arc lamp</p>
        <p class="text-sm text-muted-foreground">Brushed brass, dimmable, 2 m fabric cord.</p>
        <div class="mt-auto flex gap-2"><button type="button" class="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">Add to cart · $89</button><button type="button" data-dv-action="hide:quick-look" class="rounded-md border border-border px-3 py-1.5 text-xs">Close</button></div>
      </div>
    </div>
  </div>
</main>`

const STEPS = [
  ['Describe a page', 'Say what it needs in a sentence. Variant drafts three directions.'],
  ['Pick and refine', 'Keep the one you like, then tweak any element by asking.'],
  ['Export the code', 'Take clean HTML or React with your tokens to production.'],
]

const ONBOARDING = `<main class="flex min-h-screen flex-col bg-background p-5 font-sans text-foreground">
  <div data-dv-name="steps" class="flex-1">
    ${STEPS.map(
      ([title, text], i) =>
        `<section data-dv-state="${i ? 'inactive' : 'active'}" class="hidden h-full flex-col justify-center gap-2 rounded-xl bg-surface p-6 data-[dv-state=active]:flex">
      <span class="text-xs font-medium text-muted-foreground">Step ${i + 1} of ${STEPS.length}</span>
      <h2 class="font-display text-2xl font-bold">${title}</h2>
      <p class="text-sm text-muted-foreground">${text}</p>
    </section>`,
    ).join('\n    ')}
  </div>
  <div class="mt-4 flex items-center justify-between">
    <button type="button" data-dv-action="prev:steps" class="rounded-md border border-border px-3 py-1.5 text-sm">Back</button>
    <div class="flex gap-1.5">
      ${STEPS.map(
        (_, i) =>
          `<button type="button" aria-label="Step ${i + 1}" data-dv-action="select:steps" data-dv-state="${i ? 'inactive' : 'active'}" class="size-2.5 rounded-full bg-muted transition-colors data-[dv-state=active]:bg-primary"></button>`,
      ).join('')}
    </div>
    <button type="button" data-dv-action="next:steps" class="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Next</button>
  </div>
</main>`

export const MICROFLOW_TEMPLATES: MicroflowTemplate[] = [
  {
    id: 'variants-picker',
    name: 'Variant: variants picker',
    description: 'Variant’s own picker: three options with tabs along the bottom.',
    html: VARIANTS_PICKER,
  },
  {
    id: 'card-hover',
    name: 'Card hover preview',
    description: 'Cards lift on hover and open a quick look.',
    html: CARD_HOVER,
  },
  {
    id: 'onboarding-steps',
    name: 'Onboarding steps',
    description: 'Three steps with back, next and dots.',
    html: ONBOARDING,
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
    idea: 'small thumbnails; hovering one lifts a large preview that covers the main area (group-hover), clicking pins it (select)',
  },
  {
    name: 'Bottom tabs',
    idea: 'options as tabs along the bottom; the active tab is highlighted and swaps the main area (select)',
  },
  {
    name: 'Carousel',
    idea: 'one option at a time with previous/next arrows that wrap round and dots that show and jump to the position (next, prev, select)',
  },
  {
    name: 'Popover menu',
    idea: 'a compact trigger that opens a small menu of options over the content (toggle, hide)',
  },
  {
    name: 'Accordion stack',
    idea: 'options stacked as rows; opening one expands its detail in place (toggle per row)',
  },
  {
    name: 'Side drawer',
    idea: 'a drawer slides in from the edge with the options, the main area stays visible behind it (show, hide)',
  },
  {
    name: 'Segmented control',
    idea: 'a compact segmented control at the top that switches the content below (select)',
  },
  {
    name: 'Stepper',
    idea: 'a guided sequence with numbered steps, back and next (next, prev, select)',
  },
]
