import type {
  AIProvider,
  AIRunRequest,
  AIRunResult,
  AIStreamEvent,
  ProviderStatus,
} from '../../types/ai'
import { DEFAULT_TOKENS } from '../../design-system/defaults'
import { getPreset } from '../../design-system/presets'
import { MOCK_MICROFLOW_WAYS } from '../../microflows/patterns'

/**
 * Deterministic offline provider. Used in tests, in the web demo without an API
 * key, and for UI work without spending tokens. It recognises the prompt
 * contracts in prompts.ts and answers in the expected format.
 */
const SAMPLE_SCREENS = [
  (title: string) => `<main class="min-h-screen bg-background text-foreground font-sans">
  <header class="flex items-center justify-between px-10 py-6 border-b border-border">
    <div class="font-display text-xl font-bold">${title}</div>
    <nav class="flex gap-8 text-sm text-muted-foreground"><a>Product</a><a>Pricing</a><a>About</a></nav>
    <button class="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Get started</button>
  </header>
  <section class="px-10 py-24 max-w-4xl">
    <h1 class="font-display text-6xl font-bold tracking-[var(--tracking-heading)]">Design screens at the speed of thought.</h1>
    <p class="mt-6 text-lg text-muted-foreground">Describe a page, get three directions, pick one, refine anything.</p>
    <div class="mt-10 flex gap-3"><button class="rounded-md bg-primary px-6 py-3 text-primary-foreground shadow-md">Start free</button><button class="rounded-md border border-border px-6 py-3">Watch demo</button></div>
  </section>
</main>`,
  (
    title: string,
  ) => `<main class="min-h-screen bg-surface text-surface-foreground font-sans grid grid-cols-2">
  <section class="p-16 flex flex-col justify-center gap-6">
    <span class="w-fit rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">New</span>
    <h1 class="font-display text-5xl font-bold">${title}</h1>
    <p class="text-muted-foreground">A calmer, split layout with imagery on the right.</p>
    <button class="w-fit rounded-lg bg-primary px-5 py-3 text-primary-foreground">Try it</button>
  </section>
  <img class="h-full w-full object-cover" src="https://picsum.photos/seed/variant/900/1000" alt="" />
</main>`,
  (
    title: string,
  ) => `<main class="min-h-screen bg-background font-sans p-20 flex flex-col items-center text-center gap-8">
  <h1 class="font-display text-7xl font-extrabold tracking-[var(--tracking-heading)]">${title}</h1>
  <p class="max-w-xl text-muted-foreground">Minimal and centred, lots of air.</p>
  <div class="grid grid-cols-3 gap-6 w-full max-w-5xl mt-12">
    <div class="rounded-xl bg-surface p-8 shadow-sm text-left"><h3 class="font-semibold">Fast</h3><p class="text-sm text-muted-foreground mt-2">Variants in seconds.</p></div>
    <div class="rounded-xl bg-surface p-8 shadow-sm text-left"><h3 class="font-semibold">On-brand</h3><p class="text-sm text-muted-foreground mt-2">Built on your system.</p></div>
    <div class="rounded-xl bg-surface p-8 shadow-sm text-left"><h3 class="font-semibold">Yours</h3><p class="text-sm text-muted-foreground mt-2">Export clean code.</p></div>
  </div>
</main>`,
]

/** Presets the mock answers with for the 1st, 2nd, 3rd... planned design-system option. */
const MOCK_SYSTEMS = [
  'trust',
  'midnight',
  'playful',
  'editorial',
  'earthy',
  'brutalist',
  'luxe',
  'nordic',
]

const MOCK_PLANS = [
  ['Classic hero', 'A polished centred hero with a clear primary CTA.'],
  ['Split showcase', 'Copy on the left, a large image on the right.'],
  ['Minimal grid', 'Big headline over a calm three-card grid.'],
  ['Dense dashboard', 'Information-rich panels for power users.'],
  ['Editorial', 'Magazine-style asymmetric composition.'],
  ['Playful', 'Unexpected layout with lively accents.'],
  ['Conversion', 'Tight hierarchy that funnels to one action.'],
  ['Immersive', 'Full-bleed imagery and depth.'],
]

function respond(req: AIRunRequest): string {
  const p = req.prompt
  const dirIndex = Math.abs(hash(p)) % SAMPLE_SCREENS.length
  const plan = /^Plan (\d+) distinct directions/m.exec(p)
  if (plan) {
    const n = Number(plan[1])
    return JSON.stringify({
      variants: Array.from({ length: n }, (_, i) => {
        const [name, idea] = MOCK_PLANS[i % MOCK_PLANS.length]!
        return { name, idea, layout: `Mock layout ${i + 1}`, distinct: idea }
      }),
    })
  }
  const edit = /The user selected element (el_[0-9a-z]+)/.exec(p)
  if (edit) {
    return JSON.stringify({
      ops: [{ op: 'class', id: edit[1], add: ['text-primary'], remove: [] }],
    })
  }
  // "Try 3 ways" on a microflow: a different working pattern per option.
  const way = /^Microflow way (\d+) of \d+:/m.exec(p)
  if (way) {
    const w = MOCK_MICROFLOW_WAYS[(Number(way[1]) - 1) % MOCK_MICROFLOW_WAYS.length]!
    return `<screen name="${w.name}" rationale="${w.rationale}">${w.html}</screen>`
  }
  const repair = /breaks the design-system rules[\s\S]*?\n\n([\s\S]*?)\n\nReplace each/.exec(p)
  if (repair) {
    const kind = p.includes('<element name=') ? 'element' : 'screen'
    // Naive deterministic fix: swap palette/white/black colours for tokens.
    const html = repair[1]!.replace(
      /\b(bg|text|border)-(?:white|black|[a-z]+-\d{2,3})\b/g,
      (_, k: string) =>
        k === 'text' ? 'text-foreground' : k === 'bg' ? 'bg-background' : 'border-border',
    )
    return `<${kind} name="Repaired" rationale="Mock repair.">${html}</${kind}>`
  }
  if (/is a screenshot|are screenshots/.test(p)) {
    const name = /editable screen called "([^"]+)"/.exec(p)?.[1] ?? 'Imported'
    return `<screen name="${name}" rationale="Mock rebuild of the screenshot." device="mobile">${SAMPLE_SCREENS[2]!(name)}</screen>`
  }
  if (p.includes('<sections name=')) {
    return `<sections name="Mock sections ${dirIndex + 1}" rationale="Mock new sections."><section class="px-10 py-20 bg-surface"><h2 class="font-display text-4xl font-bold">Mock features ${dirIndex + 1}</h2><div class="mt-8 grid grid-cols-3 gap-6"><div class="rounded-lg bg-background p-6 shadow-sm">Fast</div><div class="rounded-lg bg-background p-6 shadow-sm">On-brand</div><div class="rounded-lg bg-background p-6 shadow-sm">Yours</div></div></section><section class="px-10 py-24"><div class="flex h-[640px] items-end rounded-xl bg-surface p-10"><p class="font-display text-3xl">Mock showcase ${dirIndex + 1}</p></div></section></sections>`
  }
  if (p.includes('<element name=')) {
    return `<element name="Mock alternative" rationale="A mock element variant."><button class="rounded-full bg-accent px-6 py-3 font-semibold text-accent-foreground shadow-lg">Mock button ${dirIndex + 1}</button></element>`
  }
  // A new or edited microflow frame: answer with a working interaction.
  if (p.includes('This is a microflow frame') && p.includes('<screen name=')) {
    const w = MOCK_MICROFLOW_WAYS[dirIndex % MOCK_MICROFLOW_WAYS.length]!
    return `<screen name="Mock ${w.name.toLowerCase()}" rationale="${w.rationale}">${w.html}</screen>`
  }
  if (p.includes('<screen name=')) {
    const name = /Design the screen "([^"]+)"/.exec(p)?.[1] ?? 'Screen'
    return `<screen name="Mock direction ${dirIndex + 1}" rationale="Mock output for offline development.">${SAMPLE_SCREENS[dirIndex]!(name)}</screen>`
  }
  if (p.includes('"tokens"')) {
    // With a planner brief, each option maps to a visibly different preset
    // (light/dark, serif/sans, sharp/round), so pickers show real choices.
    const planName = /Brief for this option:\n([^:\n]+):/.exec(p)?.[1]
    const planIndex = planName ? MOCK_PLANS.findIndex(([name]) => name === planName) : -1
    const preset = planIndex >= 0 ? getPreset(MOCK_SYSTEMS[planIndex % MOCK_SYSTEMS.length]!) : null
    if (preset)
      return (
        '```json\n' +
        JSON.stringify({
          label: preset.name,
          rationale: preset.description,
          tokens: preset.tokens,
        }) +
        '\n```'
      )
    const tokens = structuredClone(DEFAULT_TOKENS)
    const hues = ['#0ea5e9', '#e11d48', '#16a34a', '#9333ea']
    tokens.colors.primary = hues[dirIndex % hues.length]!
    return (
      '```json\n' +
      JSON.stringify({ label: `Mock system ${dirIndex + 1}`, rationale: 'Mock', tokens }) +
      '\n```'
    )
  }
  if (p.includes('Asked so far')) {
    const asked = (p.match(/Q: /g) ?? []).length
    if (asked >= 2)
      return JSON.stringify({
        done: true,
        summary: 'Mock summary',
        brief: { productName: 'Mock', personality: ['clean'] },
      })
    return JSON.stringify({
      done: false,
      questions: [
        {
          id: `q${asked}`,
          question: asked === 0 ? 'What is the product called?' : 'How should it feel?',
          kind: asked === 0 ? 'text' : 'multi',
          options: asked === 0 ? undefined : ['Calm', 'Bold', 'Playful', 'Premium'],
          suggestion: asked === 0 ? 'Variant' : 'Calm',
        },
      ],
    })
  }
  if (p.includes('Classify as json')) {
    const msg = /User: (.*)/.exec(p)?.[1] ?? ''
    if (/add|new|create/i.test(msg))
      return JSON.stringify({ kind: 'add-screen', name: 'New page', request: msg })
    return JSON.stringify({ kind: 'reply', text: `Mock reply to: ${msg}` })
  }
  // A chat turn asking for more of a page: route it like a model would.
  if (p.includes('add exactly one action')) {
    // The last "User:" line is this turn; earlier ones are history.
    const msg = [...p.matchAll(/^User: (.*)$/gm)].at(-1)?.[1] ?? ''
    const screenId = /\(id (scr_[\w-]+),/.exec(req.system ?? '')?.[1]
    if (screenId && /\bsections?\b|underneath|below the/i.test(msg))
      return `I'll add new sections under what's there.\n<action>${JSON.stringify({ kind: 'screen-variants', screenId, request: msg })}</action>`
  }
  return 'Mock response.'
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}

export function createMockProvider(opts: { delayMs?: number; chunk?: number } = {}): AIProvider {
  const delay = opts.delayMs ?? 15
  const chunk = opts.chunk ?? 80
  return {
    id: 'mock',
    label: 'Offline demo (mock)',
    async detect(): Promise<ProviderStatus> {
      return { id: 'mock', label: 'Offline demo (mock)', available: true, version: '1' }
    },
    async run(req, onEvent: (e: AIStreamEvent) => void, signal): Promise<AIRunResult> {
      const text = respond(req)
      onEvent({ runId: req.runId, type: 'start' })
      for (let i = 0; i < text.length; i += chunk) {
        if (signal.aborted) {
          onEvent({ runId: req.runId, type: 'cancelled' })
          throw new DOMException('Cancelled', 'AbortError')
        }
        onEvent({ runId: req.runId, type: 'delta', text: text.slice(i, i + chunk) })
        if (delay) await new Promise((r) => setTimeout(r, delay))
      }
      onEvent({ runId: req.runId, type: 'done', text })
      return { runId: req.runId, text }
    },
  }
}
