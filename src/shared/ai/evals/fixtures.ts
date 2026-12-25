import type { DesignTokens } from '../../types/design-system'

/**
 * Eval fixtures: model responses for page, section (element) and
 * design-system generations, used by evals.test.ts to check the whole
 * pipeline (parse → sanitise → token check → repair) and the quality
 * scorer.
 *
 * These are hand-written to match the shapes real models produce, including
 * their common failure modes (chatter around the block, code fences, a full
 * HTML document, hard-coded colours, truncation, a dropped id). No real model
 * output was recorded: tests may not make paid calls. When real runs are
 * available, add their responses here as more fixtures; the scorer and the
 * expectations stay the same.
 */

export interface ScreenFixture {
  id: string
  kind: 'page'
  note: string
  response: string
  /** Minimum score after the pipeline, or 'error' when it must be rejected. */
  expect: number | 'error'
}

export interface ElementFixture {
  id: string
  kind: 'element'
  note: string
  response: string
  expect: number | 'error'
}

export interface SystemFixture {
  id: string
  kind: 'design-system'
  note: string
  /** Builds the response from the project's current tokens. */
  response: (current: DesignTokens) => string
  section?: 'colors' | 'typography' | 'radius' | 'spacing' | 'shadows'
  /** Minimum score, or a maximum when `bad` is true (the scorer must catch it). */
  expect: number
  bad?: boolean
  /** Checks that must fail for a bad fixture. */
  mustFail?: string[]
}

const GOOD_PAGE = `<main class="min-h-screen bg-background text-foreground font-sans">
  <header class="border-b border-border">
    <nav class="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
      <a href="#" class="font-display text-lg font-semibold">Ledgerly</a>
      <div class="flex items-center gap-6 text-sm text-muted-foreground">
        <a href="#" class="ds-nav-link">Product</a><a href="#" class="ds-nav-link">Pricing</a><a href="#" class="ds-nav-link">Customers</a>
      </div>
      <button class="ds-btn">Start free trial</button>
    </nav>
  </header>
  <section class="mx-auto grid max-w-6xl grid-cols-2 items-center gap-12 px-6 py-24">
    <div>
      <span class="ds-badge">New: automatic receipt matching</span>
      <h1 class="mt-4 font-display text-5xl font-bold tracking-[var(--tracking-heading)]">Close your books in two days, not two weeks.</h1>
      <p class="mt-4 max-w-prose text-lg text-muted-foreground">Ledgerly reconciles 2,400 transactions a minute and flags the 12 that need a human.</p>
      <div class="mt-8 flex gap-3"><button class="ds-btn">Start free trial</button><button class="ds-btn-secondary">Book a demo</button></div>
    </div>
    <img src="https://picsum.photos/seed/ledger/640/480" alt="Ledgerly reconciliation dashboard" class="rounded-xl shadow-lg" />
  </section>
  <section class="bg-surface py-16">
    <div class="mx-auto grid max-w-6xl grid-cols-3 gap-6 px-6">
      <div class="ds-card"><h3 class="font-semibold">Bank feeds</h3><p class="mt-2 text-sm text-muted-foreground">Connect 11,000 banks in one click.</p></div>
      <div class="ds-card"><h3 class="font-semibold">Rules that learn</h3><p class="mt-2 text-sm text-muted-foreground">Categorises 94% of spend after a week.</p></div>
      <div class="ds-card"><h3 class="font-semibold">Audit trail</h3><p class="mt-2 text-sm text-muted-foreground">Every change signed and timestamped.</p></div>
    </div>
  </section>
</main>`

export const SCREEN_FIXTURES: ScreenFixture[] = [
  {
    id: 'page-good',
    kind: 'page',
    note: 'Clean block, tokens and component classes only',
    response: `<screen name="Split hero" rationale="Copy left, product right, three proof cards.">\n${GOOD_PAGE}\n</screen>`,
    expect: 95,
  },
  {
    id: 'page-chatter-fence',
    kind: 'page',
    note: 'Model talks first and wraps the block in a code fence',
    response: `Here's a clean, conversion-focused take!\n\n\`\`\`html\n<screen name="Split hero" rationale="r">\n${GOOD_PAGE}\n</screen>\n\`\`\`\n\nLet me know if you want changes.`,
    expect: 95,
  },
  {
    id: 'page-full-document',
    kind: 'page',
    note: 'Ignores the tag contract and returns a whole HTML document',
    response: `<!doctype html><html><head><title>x</title><script src="https://cdn.tailwindcss.com"></script></head><body>${GOOD_PAGE}</body></html>`,
    expect: 95,
  },
  {
    id: 'page-hardcoded-colours',
    kind: 'page',
    note: 'Uses palette classes and white; the repair pass must fix them',
    response: `<screen name="Loud" rationale="r">${GOOD_PAGE.replace('bg-background text-foreground', 'bg-white text-gray-900').replace('bg-surface py-16', 'bg-slate-100 py-16')}</screen>`,
    expect: 95,
  },
  {
    id: 'page-truncated',
    kind: 'page',
    note: 'Output cut off mid-tag (hit max tokens); parsed as far as it is well formed',
    response: `<screen name="Cut" rationale="r">${GOOD_PAGE.slice(0, 1400)}`,
    expect: 70,
  },
  {
    id: 'page-script-and-handlers',
    kind: 'page',
    note: 'Adds a script and onclick; both must be stripped',
    response: `<screen name="Busy" rationale="r">${GOOD_PAGE.replace('<button class="ds-btn">Start free trial</button>', '<button class="ds-btn" onclick="track()">Start free trial</button><script>track()</script>')}</screen>`,
    expect: 95,
  },
  {
    id: 'page-refusal-prose',
    kind: 'page',
    note: 'No markup at all',
    response: "I'm sorry, I can't help with designing that page.",
    expect: 'error',
  },
]

const SCREEN_WITH_IDS = `<main data-dv-id="el_main01" class="bg-background"><header data-dv-id="el_head01" class="px-6 py-4"><nav data-dv-id="el_nav001" class="flex gap-6"><a data-dv-id="el_link01" href="#">Home</a><a data-dv-id="el_link02" href="#">Pricing</a></nav></header><section data-dv-id="el_hero01" class="py-24"><h1 data-dv-id="el_h1aaaa">Old headline</h1></section></main>`

export const ELEMENT_BASE = { screen: SCREEN_WITH_IDS, elementId: 'el_nav001' as const }

export const ELEMENT_FIXTURES: ElementFixture[] = [
  {
    id: 'element-good',
    kind: 'element',
    note: 'One root, token classes, keeps the links',
    response: `<element name="Pill nav" rationale="Links in a soft pill."><nav class="flex items-center gap-1 rounded-full bg-surface p-1"><a href="#" class="ds-nav-link rounded-full bg-background px-4 py-2 shadow-sm">Home</a><a href="#" class="ds-nav-link px-4 py-2">Pricing</a></nav></element>`,
    expect: 95,
  },
  {
    id: 'element-fenced',
    kind: 'element',
    note: 'Fenced, with a sentence before',
    response:
      'Sure:\n```html\n<element name="Underline nav" rationale="r"><nav class="flex gap-8 border-b border-border"><a href="#" class="ds-nav-link border-b-2 border-primary pb-2">Home</a><a href="#" class="ds-nav-link pb-2">Pricing</a></nav></element>\n```',
    expect: 95,
  },
  {
    id: 'element-palette',
    kind: 'element',
    note: 'Hard-coded blue; repair must fix it',
    response: `<element name="Blue nav" rationale="r"><nav class="flex gap-6 bg-blue-600 text-white px-4 py-2"><a href="#">Home</a><a href="#">Pricing</a></nav></element>`,
    expect: 90,
  },
  {
    id: 'element-empty',
    kind: 'element',
    note: 'Block with nothing in it',
    response: '<element name="x" rationale="y"></element>',
    expect: 'error',
  },
]

const json = (label: string, tokens: unknown) =>
  'Here is the system:\n```json\n' +
  JSON.stringify({ label, rationale: 'r', tokens }, null, 2) +
  '\n```'

function warm(current: DesignTokens): DesignTokens {
  const t = structuredClone(current)
  Object.assign(t.colors, {
    background: '#fffaf5',
    foreground: '#1c1410',
    surface: '#f6ede4',
    'surface-foreground': '#1c1410',
    primary: '#b4471b',
    'primary-foreground': '#ffffff',
    accent: '#f2c14e',
    'accent-foreground': '#1c1410',
    'muted-foreground': '#6b5a4e',
  })
  t.typography.fonts.display = { family: 'Fraunces', googleFont: 'Fraunces', weights: [600, 700] }
  return t
}

export const SYSTEM_FIXTURES: SystemFixture[] = [
  {
    id: 'system-good',
    kind: 'design-system',
    note: 'Warm palette with readable pairs',
    response: (c) => json('Warm studio', warm(c)),
    expect: 95,
  },
  {
    id: 'system-low-contrast',
    kind: 'design-system',
    note: 'Pale primary with white text: the scorer must flag contrast',
    response: (c) => {
      const t = warm(c)
      t.colors.primary = '#f9b8a0'
      return json('Pastel', t)
    },
    expect: 90,
    bad: true,
    mustFail: ['contrast-aa'],
  },
  {
    id: 'system-missing-keys',
    kind: 'design-system',
    note: 'Drops colour keys the screens rely on',
    response: (c) => {
      const t = warm(c) as unknown as { colors: Record<string, string> }
      delete t.colors['surface-foreground']
      delete t.colors.ring
      return json('Sparse', t)
    },
    expect: 90,
    bad: true,
    mustFail: ['all-colour-keys'],
  },
  {
    id: 'system-section-leak',
    kind: 'design-system',
    note: 'Asked for colours only, also changed radius',
    response: (c) => {
      const t = warm(c)
      t.typography = structuredClone(c.typography)
      t.radius = { ...t.radius, md: '2px' }
      return json('Leaky', t)
    },
    section: 'colors',
    expect: 90,
    bad: true,
    mustFail: ['section-only'],
  },
]
