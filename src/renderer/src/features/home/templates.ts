import { createDesignSystem, DEFAULT_TOKENS, EMPTY_BRIEF } from '@shared/design-system/defaults'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import { newProjectId, newScreenId, newVariantId, nowIso } from '@shared/ids'
import type {
  ColorTokens,
  DesignBrief,
  DesignTokens,
  DevicePreset,
  Project,
  Screen,
} from '@shared/types'
import { DEFAULT_PROJECT_VIEWPORT, DEVICE_SIZES, PROJECT_SCHEMA_VERSION } from '@shared/types'

/**
 * Starting points on the project home. Each template is a design system
 * (tokens + brief) and optionally a few ready screens written with semantic
 * token classes only, so they restyle with the system like generated screens.
 */
export interface ProjectTemplate {
  id: string
  name: string
  description: string
  /** Shown as a chip on the card. */
  category: 'Start' | 'Website' | 'App' | 'Commerce'
  tokens: DesignTokens
  brief: Partial<DesignBrief>
  screens: { name: string; device: DevicePreset; html: string }[]
  /** Blank projects run the design-system interview; the rest open ready to go. */
  runInterview: boolean
}

function tokens(
  colors: Partial<ColorTokens>,
  extra: {
    sans?: string
    display?: string
    radius?: Partial<DesignTokens['radius']>
    density?: DesignTokens['spacing']['density']
    headingTracking?: number
  } = {},
): DesignTokens {
  const t = structuredClone(DEFAULT_TOKENS)
  t.colors = { ...t.colors, ...colors } as ColorTokens
  if (extra.sans)
    t.typography.fonts.sans = {
      family: extra.sans,
      googleFont: extra.sans,
      weights: [400, 500, 600, 700],
    }
  if (extra.display)
    t.typography.fonts.display = {
      family: extra.display,
      googleFont: extra.display,
      weights: [500, 600, 700],
    }
  if (extra.radius) t.radius = { ...t.radius, ...extra.radius }
  if (extra.density) t.spacing.density = extra.density
  if (extra.headingTracking !== undefined) t.typography.headingTracking = extra.headingTracking
  return t
}

const SAAS_HOME = `<main class="min-h-screen bg-background text-foreground font-sans">
  <header class="flex items-center justify-between px-12 py-5 border-b border-border">
    <div class="font-display text-lg font-bold">Northwind</div>
    <nav class="flex gap-8 text-sm text-muted-foreground"><a>Product</a><a>Customers</a><a>Pricing</a><a>Docs</a></nav>
    <div class="flex gap-3"><button class="px-4 py-2 text-sm">Sign in</button><button class="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Start free</button></div>
  </header>
  <section class="mx-auto max-w-5xl px-12 pt-24 pb-16 text-center">
    <span class="inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">New: workflows that write themselves</span>
    <h1 class="mt-6 font-display text-6xl font-bold tracking-[var(--tracking-heading)]">Ship the roadmap, not the busywork.</h1>
    <p class="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">Northwind plans sprints, writes the tickets and keeps every team in sync, so you can spend the week building.</p>
    <div class="mt-10 flex justify-center gap-3"><button class="rounded-md bg-primary px-6 py-3 font-medium text-primary-foreground shadow-md">Start free trial</button><button class="rounded-md border border-border px-6 py-3 font-medium">Book a demo</button></div>
  </section>
  <section class="mx-auto grid max-w-5xl grid-cols-3 gap-6 px-12 pb-24">
    <div class="rounded-xl border border-border bg-surface p-6"><div class="h-9 w-9 rounded-lg bg-primary"></div><h3 class="mt-4 font-semibold">Plan in minutes</h3><p class="mt-2 text-sm text-muted-foreground">Turn a goal into a sprint with estimates and owners.</p></div>
    <div class="rounded-xl border border-border bg-surface p-6"><div class="h-9 w-9 rounded-lg bg-accent"></div><h3 class="mt-4 font-semibold">Stay in sync</h3><p class="mt-2 text-sm text-muted-foreground">Status updates write themselves from real work.</p></div>
    <div class="rounded-xl border border-border bg-surface p-6"><div class="h-9 w-9 rounded-lg bg-secondary"></div><h3 class="mt-4 font-semibold">See what's next</h3><p class="mt-2 text-sm text-muted-foreground">Forecasts that update as the team moves.</p></div>
  </section>
</main>`

const SAAS_PRICING = `<main class="min-h-screen bg-surface text-surface-foreground font-sans px-12 py-20">
  <div class="text-center"><h1 class="font-display text-5xl font-bold tracking-[var(--tracking-heading)]">Simple pricing</h1><p class="mt-4 text-muted-foreground">Start free. Upgrade when your team grows.</p></div>
  <div class="mx-auto mt-14 grid max-w-5xl grid-cols-3 gap-6">
    <div class="rounded-xl border border-border bg-background p-8"><h3 class="font-semibold">Starter</h3><div class="mt-4 font-display text-4xl font-bold">$0</div><p class="mt-2 text-sm text-muted-foreground">For side projects</p><button class="mt-8 w-full rounded-md border border-border py-2.5 font-medium">Get started</button></div>
    <div class="rounded-xl bg-primary p-8 text-primary-foreground shadow-lg"><h3 class="font-semibold">Team</h3><div class="mt-4 font-display text-4xl font-bold">$12</div><p class="mt-2 text-sm opacity-80">Per person, per month</p><button class="mt-8 w-full rounded-md bg-background py-2.5 font-medium text-foreground">Start trial</button></div>
    <div class="rounded-xl border border-border bg-background p-8"><h3 class="font-semibold">Enterprise</h3><div class="mt-4 font-display text-4xl font-bold">Custom</div><p class="mt-2 text-sm text-muted-foreground">SSO, audit logs, support</p><button class="mt-8 w-full rounded-md border border-border py-2.5 font-medium">Talk to sales</button></div>
  </div>
</main>`

const APP_WELCOME = `<main class="min-h-screen bg-background text-foreground font-sans flex flex-col px-6 pt-20 pb-10">
  <div class="mx-auto h-56 w-56 rounded-full bg-secondary"></div>
  <h1 class="mt-12 font-display text-3xl font-bold tracking-[var(--tracking-heading)]">Build habits that actually stick</h1>
  <p class="mt-3 text-muted-foreground">Tiny daily steps, gentle reminders and streaks you'll want to keep.</p>
  <div class="mt-auto flex flex-col gap-3"><button class="rounded-full bg-primary py-4 font-semibold text-primary-foreground">Get started</button><button class="py-3 text-sm font-medium text-muted-foreground">I already have an account</button></div>
</main>`

const APP_HOME = `<main class="min-h-screen bg-surface text-surface-foreground font-sans px-5 pt-14 pb-8">
  <div class="flex items-center justify-between"><div><p class="text-sm text-muted-foreground">Tuesday</p><h1 class="font-display text-2xl font-bold">Good morning, Sam</h1></div><div class="h-10 w-10 rounded-full bg-accent"></div></div>
  <div class="mt-6 rounded-xl bg-primary p-5 text-primary-foreground"><p class="text-sm opacity-80">Today's progress</p><div class="mt-1 font-display text-4xl font-bold">3 of 5</div><div class="mt-4 h-2 rounded-full bg-background/30"><div class="h-2 w-3/5 rounded-full bg-background"></div></div></div>
  <h2 class="mt-8 font-semibold">Habits</h2>
  <ul class="mt-3 flex flex-col gap-3">
    <li class="flex items-center gap-3 rounded-lg bg-background p-4"><div class="h-6 w-6 rounded-full bg-success"></div><span class="flex-1 font-medium">Drink water</span><span class="text-sm text-muted-foreground">8 days</span></li>
    <li class="flex items-center gap-3 rounded-lg bg-background p-4"><div class="h-6 w-6 rounded-full bg-success"></div><span class="flex-1 font-medium">Read 10 pages</span><span class="text-sm text-muted-foreground">3 days</span></li>
    <li class="flex items-center gap-3 rounded-lg bg-background p-4"><div class="h-6 w-6 rounded-full border-2 border-border"></div><span class="flex-1 font-medium">Stretch</span><span class="text-sm text-muted-foreground">New</span></li>
  </ul>
</main>`

const DASHBOARD = `<main class="min-h-screen bg-background text-foreground font-sans flex">
  <aside class="w-60 border-r border-border bg-surface p-5"><div class="font-display font-bold">Pulse</div><nav class="mt-8 flex flex-col gap-1 text-sm"><a class="rounded-md bg-muted px-3 py-2 font-medium">Overview</a><a class="px-3 py-2 text-muted-foreground">Revenue</a><a class="px-3 py-2 text-muted-foreground">Customers</a><a class="px-3 py-2 text-muted-foreground">Reports</a><a class="px-3 py-2 text-muted-foreground">Settings</a></nav></aside>
  <section class="flex-1 p-8">
    <div class="flex items-center justify-between"><h1 class="font-display text-2xl font-semibold">Overview</h1><button class="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Export</button></div>
    <div class="mt-6 grid grid-cols-4 gap-4">
      <div class="rounded-lg border border-border bg-surface p-5"><p class="text-sm text-muted-foreground">Revenue</p><p class="mt-2 font-display text-3xl font-semibold">$48.2k</p><p class="mt-1 text-xs text-success">+12% this month</p></div>
      <div class="rounded-lg border border-border bg-surface p-5"><p class="text-sm text-muted-foreground">Active users</p><p class="mt-2 font-display text-3xl font-semibold">2,931</p><p class="mt-1 text-xs text-success">+4%</p></div>
      <div class="rounded-lg border border-border bg-surface p-5"><p class="text-sm text-muted-foreground">Churn</p><p class="mt-2 font-display text-3xl font-semibold">1.8%</p><p class="mt-1 text-xs text-destructive">+0.2%</p></div>
      <div class="rounded-lg border border-border bg-surface p-5"><p class="text-sm text-muted-foreground">NPS</p><p class="mt-2 font-display text-3xl font-semibold">62</p><p class="mt-1 text-xs text-muted-foreground">No change</p></div>
    </div>
    <div class="mt-4 grid grid-cols-3 gap-4"><div class="col-span-2 h-72 rounded-lg border border-border bg-surface p-5"><p class="font-medium">Revenue over time</p><div class="mt-6 flex h-48 items-end gap-3"><div class="h-1/3 flex-1 rounded-t-md bg-primary/40"></div><div class="h-1/2 flex-1 rounded-t-md bg-primary/50"></div><div class="h-2/5 flex-1 rounded-t-md bg-primary/60"></div><div class="h-2/3 flex-1 rounded-t-md bg-primary/70"></div><div class="h-3/4 flex-1 rounded-t-md bg-primary/80"></div><div class="h-full flex-1 rounded-t-md bg-primary"></div></div></div><div class="h-72 rounded-lg border border-border bg-surface p-5"><p class="font-medium">Top plans</p><ul class="mt-4 flex flex-col gap-3 text-sm"><li class="flex justify-between"><span>Team</span><span class="text-muted-foreground">54%</span></li><li class="flex justify-between"><span>Starter</span><span class="text-muted-foreground">31%</span></li><li class="flex justify-between"><span>Enterprise</span><span class="text-muted-foreground">15%</span></li></ul></div></div>
  </section>
</main>`

const PORTFOLIO = `<main class="min-h-screen bg-background text-foreground font-sans px-16 py-12">
  <header class="flex items-center justify-between"><div class="font-display text-xl">Ada Moreno</div><nav class="flex gap-8 text-sm text-muted-foreground"><a>Work</a><a>About</a><a>Contact</a></nav></header>
  <section class="mt-28 max-w-4xl"><h1 class="font-display text-7xl leading-tight tracking-[var(--tracking-heading)]">Product designer making calm software for busy people.</h1><p class="mt-8 max-w-xl text-lg text-muted-foreground">Ten years across fintech and health. Currently leading design at a small studio in Lisbon.</p></section>
  <section class="mt-24 grid grid-cols-2 gap-8">
    <div><div class="aspect-[4/3] rounded-lg bg-muted"></div><h3 class="mt-4 font-display text-xl">Ledger, banking for freelancers</h3><p class="mt-1 text-sm text-muted-foreground">Brand, app, 2025</p></div>
    <div><div class="aspect-[4/3] rounded-lg bg-secondary"></div><h3 class="mt-4 font-display text-xl">Tend, a clinic booking system</h3><p class="mt-1 text-sm text-muted-foreground">Research, product, 2024</p></div>
  </section>
</main>`

const STORE = `<main class="min-h-screen bg-background text-foreground font-sans">
  <div class="bg-foreground py-2 text-center text-xs text-background">Free shipping over $80</div>
  <header class="flex items-center justify-between px-12 py-5"><nav class="flex gap-6 text-sm"><a>New</a><a>Men</a><a>Women</a><a>Sale</a></nav><div class="font-display text-2xl font-bold tracking-[var(--tracking-heading)]">FORMA</div><div class="flex gap-6 text-sm"><a>Search</a><a>Bag (2)</a></div></header>
  <section class="mx-12 flex h-96 items-end rounded-xl bg-muted p-12"><div><h1 class="font-display text-5xl font-bold tracking-[var(--tracking-heading)]">The winter edit</h1><button class="mt-6 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">Shop now</button></div></section>
  <section class="grid grid-cols-4 gap-6 px-12 py-16">
    <div><div class="aspect-[3/4] rounded-lg bg-surface"></div><p class="mt-3 text-sm font-medium">Wool overcoat</p><p class="text-sm text-muted-foreground">$240</p></div>
    <div><div class="aspect-[3/4] rounded-lg bg-surface"></div><p class="mt-3 text-sm font-medium">Merino crew</p><p class="text-sm text-muted-foreground">$90</p></div>
    <div><div class="aspect-[3/4] rounded-lg bg-surface"></div><p class="mt-3 text-sm font-medium">Canvas tote</p><p class="text-sm text-muted-foreground">$45</p></div>
    <div><div class="relative aspect-[3/4] rounded-lg bg-surface"><span class="absolute top-3 left-3 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">Sale</span></div><p class="mt-3 text-sm font-medium">Leather boots</p><p class="text-sm text-muted-foreground">$180</p></div>
  </section>
</main>`

export const TEMPLATES: ProjectTemplate[] = [
  {
    id: 'blank',
    name: 'Blank project',
    description: 'Start empty. A short interview sets up your design system.',
    category: 'Start',
    tokens: structuredClone(DEFAULT_TOKENS),
    brief: {},
    screens: [],
    runInterview: true,
  },
  {
    id: 'saas',
    name: 'SaaS website',
    description: 'Landing and pricing pages for a software product.',
    category: 'Website',
    tokens: tokens(
      {
        primary: '#5b5bd6',
        ring: '#5b5bd6',
        accent: '#f5a524',
        secondary: '#eef0ff',
        'secondary-foreground': '#3a3aa8',
      },
      { radius: { md: '8px', lg: '12px', xl: '16px' } },
    ),
    brief: {
      productName: 'Northwind',
      productDescription: 'Project planning software that writes tickets and status updates.',
      audience: 'Product and engineering teams',
      personality: ['confident', 'clear', 'modern'],
    },
    screens: [
      { name: 'Home', device: 'desktop', html: SAAS_HOME },
      { name: 'Pricing', device: 'desktop', html: SAAS_PRICING },
    ],
    runInterview: false,
  },
  {
    id: 'mobile-app',
    name: 'Mobile app',
    description: 'Welcome and home screens for a friendly phone app.',
    category: 'App',
    tokens: tokens(
      {
        primary: '#0f9f8f',
        ring: '#0f9f8f',
        secondary: '#d9f3ee',
        'secondary-foreground': '#0b5e55',
        accent: '#ff8a5b',
        surface: '#f3f7f6',
      },
      {
        sans: 'Nunito',
        display: 'Nunito',
        radius: { md: '14px', lg: '20px', xl: '28px' },
        headingTracking: -0.01,
      },
    ),
    brief: {
      productName: 'Sprout',
      productDescription: 'A habit tracker with gentle reminders and streaks.',
      audience: 'People building small daily habits',
      personality: ['warm', 'playful', 'encouraging'],
    },
    screens: [
      { name: 'Welcome', device: 'mobile', html: APP_WELCOME },
      { name: 'Today', device: 'mobile', html: APP_HOME },
    ],
    runInterview: false,
  },
  {
    id: 'dashboard',
    name: 'Dashboard',
    description: 'A dark analytics overview with stats, a chart and a sidebar.',
    category: 'App',
    tokens: tokens(
      {
        background: '#0b0d12',
        foreground: '#e8eaf0',
        surface: '#141821',
        'surface-foreground': '#e8eaf0',
        muted: '#1c2130',
        'muted-foreground': '#8a93a8',
        border: '#242a38',
        primary: '#3b82f6',
        ring: '#3b82f6',
        secondary: '#1c2130',
        'secondary-foreground': '#e8eaf0',
        success: '#22c55e',
        destructive: '#ef4444',
      },
      { density: 'compact', radius: { md: '8px', lg: '10px' } },
    ),
    brief: {
      productName: 'Pulse',
      productDescription: 'Revenue and customer analytics for subscription businesses.',
      audience: 'Founders and finance teams',
      personality: ['precise', 'calm', 'technical'],
    },
    screens: [{ name: 'Overview', device: 'desktop', html: DASHBOARD }],
    runInterview: false,
  },
  {
    id: 'portfolio',
    name: 'Portfolio',
    description: 'An editorial personal site with a serif headline and case studies.',
    category: 'Website',
    tokens: tokens(
      {
        background: '#f7f4ee',
        foreground: '#1d1b18',
        surface: '#efe9df',
        muted: '#e6ded1',
        'muted-foreground': '#6f675c',
        border: '#ddd4c6',
        primary: '#1d1b18',
        'primary-foreground': '#f7f4ee',
        secondary: '#d9cbb4',
        accent: '#b4532a',
      },
      {
        display: 'Fraunces',
        radius: { sm: '2px', md: '4px', lg: '6px' },
        density: 'spacious',
        headingTracking: -0.03,
      },
    ),
    brief: {
      productName: 'Ada Moreno',
      productDescription: 'Portfolio for an independent product designer.',
      audience: 'Hiring managers and studio clients',
      personality: ['editorial', 'calm', 'crafted'],
    },
    screens: [{ name: 'Home', device: 'desktop', html: PORTFOLIO }],
    runInterview: false,
  },
  {
    id: 'store',
    name: 'Online store',
    description: 'A fashion storefront with a hero banner and product grid.',
    category: 'Commerce',
    tokens: tokens(
      {
        background: '#ffffff',
        foreground: '#111111',
        surface: '#f4f4f4',
        muted: '#e9e7e3',
        'muted-foreground': '#6b6b6b',
        primary: '#111111',
        'primary-foreground': '#ffffff',
        accent: '#ff5a1f',
        'accent-foreground': '#ffffff',
      },
      { sans: 'DM Sans', display: 'DM Sans', radius: { md: '6px', lg: '8px', xl: '12px' } },
    ),
    brief: {
      productName: 'Forma',
      productDescription: 'A minimal clothing store.',
      audience: 'Style-conscious shoppers',
      personality: ['minimal', 'bold', 'premium'],
    },
    screens: [{ name: 'Home', device: 'desktop', html: STORE }],
    runInterview: false,
  },
]

const SCREEN_GAP = 160

/** Canvas frames for a template's screens, laid out left to right. */
export function templateFrames(t: Pick<ProjectTemplate, 'screens'>) {
  let x = 0
  return t.screens.map((s) => {
    const size = DEVICE_SIZES[s.device]
    const frame = { x, y: 0, ...size }
    x += size.width + SCREEN_GAP
    return frame
  })
}

/** A new, ready-to-save project built from a template. */
export function createProjectFromTemplate(t: ProjectTemplate, name?: string): Project {
  const now = nowIso()
  const projectName = name ?? (t.id === 'blank' ? 'Untitled' : t.name)
  const ds = createDesignSystem(`${projectName} system`)
  ds.tokens = structuredClone(t.tokens)
  ds.brief = { ...structuredClone(EMPTY_BRIEF), ...structuredClone(t.brief) }
  const frames = templateFrames(t)
  const screens: Screen[] = t.screens.map((s, i) => {
    const id = newScreenId()
    const variantId = newVariantId()
    return {
      id,
      name: s.name,
      device: s.device,
      frame: frames[i]!,
      variants: [
        {
          id: variantId,
          screenId: id,
          label: 'Template',
          html: normalizeScreenHtml(s.html),
          source: { kind: 'import' },
          status: 'ready',
          createdAt: now,
        },
      ],
      currentVariantId: variantId,
      variantGroups: [],
      createdAt: now,
      updatedAt: now,
    }
  })
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: newProjectId(),
    name: projectName,
    onboarded: !t.runInterview,
    designSystem: ds,
    screens,
    chat: [],
    viewport: {
      ...DEFAULT_PROJECT_VIEWPORT,
      zoom: screens.some((s) => s.device === 'mobile') ? 0.6 : 0.35,
    },
    createdAt: now,
    updatedAt: now,
  }
}
