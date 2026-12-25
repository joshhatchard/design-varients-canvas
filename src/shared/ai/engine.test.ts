import { describe, expect, it } from 'vitest'
import { createMockProvider } from './providers/mock'
import {
  classifyIntent,
  editElement,
  editScreen,
  generateDesignSystemCandidates,
  generateElementVariants,
  generateScreenVariants,
  nextInterviewStep,
  planVariants,
  screenFromScreenshot,
} from './engine'
import type { AIRunInput, AIRunner } from './runner'
import { chatTurnPrompt } from './prompts'
import { createDesignSystem } from '../design-system/defaults'
import { PROJECT_SCHEMA_VERSION, type Project } from '../types/project'
import type { Screen } from '../types/screen'

const mock = createMockProvider({ delayMs: 0, chunk: 37 })
let n = 0

/** Runner on top of the mock provider that records every input it was given. */
function recordingRunner(override?: (input: AIRunInput) => string | undefined) {
  const calls: AIRunInput[] = []
  const runner: AIRunner = async (input, opts) => {
    calls.push(input)
    const custom = override?.(input)
    if (custom !== undefined) {
      opts?.onDelta?.(custom)
      return custom
    }
    let text = ''
    const r = await mock.run(
      { runId: `r${n++}`, provider: 'mock', ...input },
      (e) => {
        if (e.type === 'delta') {
          text += e.text
          opts?.onDelta?.(text)
        }
      },
      opts?.signal ?? new AbortController().signal,
    )
    return r.text
  }
  return { runner, calls }
}

const screen: Screen = {
  id: 'scr_1',
  name: 'Landing',
  device: 'desktop',
  frame: { x: 0, y: 0, width: 1440, height: 1024 },
  variants: [],
  variantGroups: [],
  createdAt: '',
  updatedAt: '',
}

const pricing: Screen = {
  ...screen,
  id: 'scr_2',
  name: 'Pricing',
  currentVariantId: 'var_1',
  variants: [
    {
      id: 'var_1',
      screenId: 'scr_2',
      label: 'v1',
      html: '<main data-dv-id="el_main01"><header data-dv-id="el_head01"><nav data-dv-id="el_nav001">Logo</nav></header><section>Plans</section><footer data-dv-id="el_foot01">© 2027</footer></main>',
      source: { kind: 'import' },
      status: 'ready',
      createdAt: '',
    },
  ],
}

const project: Project = {
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id: 'prj_1',
  name: 'Test',
  onboarded: true,
  designSystem: createDesignSystem(),
  screens: [screen, pricing],
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '',
  updatedAt: '',
}

describe('planner', () => {
  it('plans first, then gives each variant its own brief', async () => {
    const { runner, calls } = recordingRunner()
    const plans: string[] = []
    const out = await generateScreenVariants({
      runner,
      project,
      screen,
      request: 'a landing page',
      count: 3,
      onPlan: (p) => plans.push(...p.map((x) => x.name)),
    })
    expect(out).toHaveLength(3)
    for (const v of out) {
      expect(v).not.toBeInstanceOf(Error)
      if (!(v instanceof Error)) {
        expect(v.html).toContain('<main')
        expect(v.violations).toEqual([])
      }
    }
    expect(calls[0]!.prompt).toMatch(/^Plan 3 distinct directions/m)
    expect(calls[0]!.effort).toBe('low')
    expect(plans).toEqual(['Classic hero', 'Split showcase', 'Minimal grid'])
    const generations = calls.slice(1)
    expect(generations).toHaveLength(3)
    // Each generation gets its own plan and is told about its siblings.
    expect(generations[0]!.prompt).toContain('Brief for this variant:\nClassic hero')
    expect(generations[0]!.prompt).toContain('(Split showcase, Minimal grid)')
    expect(generations[2]!.prompt).toContain('Brief for this variant:\nMinimal grid')
    // The system prompt is identical across the parallel runs (prompt caching).
    expect(new Set(generations.map((c) => c.system)).size).toBe(1)
  })

  it('reuses the nav and footer from an existing screen', async () => {
    const { runner, calls } = recordingRunner()
    await generateScreenVariants({ runner, project, screen, request: 'x', count: 1 })
    const prompt = calls.at(-1)!.prompt
    expect(prompt).toContain('<header data-dv-id="el_head01">')
    expect(prompt).toContain('<footer data-dv-id="el_foot01">')
    expect(prompt).not.toContain('<section>Plans</section>')
  })

  it('skips the planner for a single variant or when turned off', async () => {
    const a = recordingRunner()
    await generateScreenVariants({ runner: a.runner, project, screen, request: 'x', count: 1 })
    expect(a.calls).toHaveLength(1)
    const b = recordingRunner()
    await generateScreenVariants({
      runner: b.runner,
      project,
      screen,
      request: 'x',
      count: 2,
      plan: false,
    })
    expect(b.calls).toHaveLength(2)
  })

  it('falls back to built-in directions when the planner fails', async () => {
    const { runner } = recordingRunner((i) =>
      i.prompt.startsWith('Subject:') ? 'Sorry, no plan today.' : undefined,
    )
    const { plans, planned } = await planVariants({
      runner,
      project,
      target: 'screen',
      subject: 'x',
      request: 'y',
      count: 4,
    })
    expect(planned).toBe(false)
    expect(plans).toHaveLength(4)
  })

  it('tops up when the planner returns too few plans', async () => {
    const { runner } = recordingRunner((i) =>
      i.prompt.startsWith('Subject:')
        ? '{"variants": [{"name": "Only one", "idea": "x", "layout": "y", "distinct": "z"}]}'
        : undefined,
    )
    const { plans, planned } = await planVariants({
      runner,
      project,
      target: 'screen',
      subject: 'x',
      request: 'y',
      count: 3,
    })
    expect(planned).toBe(true)
    expect(plans.map((p) => p.name)).toEqual(['Only one', 'Direction 2', 'Direction 3'])
  })
})

describe('variants', () => {
  it('streams partial screens with no half-written tags', async () => {
    const { runner } = recordingRunner()
    const partials: string[] = []
    await generateScreenVariants({
      runner,
      project,
      screen,
      request: 'x',
      count: 1,
      onProgress: (p) => p.partial && partials.push(p.partial.html),
    })
    expect(partials.length).toBeGreaterThan(3)
    for (const html of partials) expect(html).not.toMatch(/<[^>]*$/)
  })

  it('returns an Error for a variant whose output has no markup, without failing the others', async () => {
    let i = 0
    const { runner } = recordingRunner((input) =>
      input.prompt.startsWith('Design the screen') && i++ === 0 ? 'I would rather not.' : undefined,
    )
    const out = await generateScreenVariants({ runner, project, screen, request: 'x', count: 2 })
    expect(out.filter((r) => r instanceof Error)).toHaveLength(1)
    expect(out.filter((r) => !(r instanceof Error))).toHaveLength(1)
  })

  it('repairs a screen that hard-codes colours', async () => {
    const { runner, calls } = recordingRunner((input) =>
      input.prompt.startsWith('Design the screen')
        ? '<screen name="Loud" rationale="r"><main class="bg-white text-gray-900"><h1>Hi</h1></main></screen>'
        : undefined,
    )
    const [r] = await generateScreenVariants({ runner, project, screen, request: 'x', count: 1 })
    if (r instanceof Error) throw r
    expect(calls.some((c) => c.prompt.includes('breaks the design-system rules'))).toBe(true)
    expect(r!.html).toBe('<main class="bg-background text-foreground"><h1>Hi</h1></main>')
    expect(r!.name).toBe('Loud')
    expect(r!.violations).toEqual([])
  })

  it('reports violations instead of repairing when repair is off', async () => {
    const { runner, calls } = recordingRunner(
      () => '<screen name="Loud"><main class="bg-blue-600"></main></screen>',
    )
    const [r] = await generateScreenVariants({
      runner,
      project,
      screen,
      request: 'x',
      count: 1,
      repair: false,
    })
    if (r instanceof Error) throw r
    expect(calls).toHaveLength(1)
    expect(r!.violations).toEqual(['bg-blue-600 (palette colour)'])
  })

  it('makes element variants with a plan each', async () => {
    const { runner, calls } = recordingRunner()
    const out = await generateElementVariants({
      runner,
      project,
      screenHtml: pricing.variants[0]!.html,
      elementId: 'el_nav001',
      request: 'make it bolder',
      count: 2,
    })
    expect(out).toHaveLength(2)
    expect(out.every((r) => !(r instanceof Error) && r.html.startsWith('<button'))).toBe(true)
    expect(calls[0]!.prompt).toMatch(/^Plan 2 distinct/m)
  })

  it('stops when cancelled', async () => {
    const slow = createMockProvider({ delayMs: 5, chunk: 5 })
    const runner: AIRunner = async (input, opts) =>
      (
        await slow.run(
          { runId: 'x', provider: 'mock', ...input },
          () => {},
          opts?.signal ?? new AbortController().signal,
        )
      ).text
    const ac = new AbortController()
    const p = generateScreenVariants({
      runner,
      project,
      screen,
      request: 'x',
      count: 2,
      signal: ac.signal,
    })
    setTimeout(() => ac.abort(), 20)
    await expect(p).rejects.toThrow(/Cancelled/)
  })
})

describe('direct element edit', () => {
  it('edits only the selected element through ops', async () => {
    const { runner, calls } = recordingRunner()
    const html = pricing.variants[0]!.html
    const r = await editElement({
      runner,
      project,
      screenHtml: html,
      elementId: 'el_nav001',
      request: 'make it the primary colour',
    })
    expect(calls[0]!.effort).toBe('low')
    expect(r.applied).toBe(1)
    expect(r.html).toContain('<nav data-dv-id="el_nav001" class="text-primary">Logo</nav>')
    expect(r.html).toContain('<footer data-dv-id="el_foot01">© 2027</footer>')
    expect(r.violations).toEqual([])
  })

  it('throws when the model returns no usable ops', async () => {
    const { runner } = recordingRunner(
      () => '{"ops": [{"op": "text", "id": "el_foot01", "value": "x"}]}',
    )
    await expect(
      editElement({
        runner,
        project,
        screenHtml: pricing.variants[0]!.html,
        elementId: 'el_nav001',
        request: 'x',
      }),
    ).rejects.toThrow(/outside the selected element/)
  })
})

describe('design system and chat', () => {
  it('generates design-system candidates', async () => {
    const { runner } = recordingRunner()
    const out = await generateDesignSystemCandidates({
      runner,
      project,
      request: 'warmer',
      count: 2,
    })
    expect(out).toHaveLength(2)
    for (const c of out) {
      if (c instanceof Error) throw c
      expect(c.tokens.colors.primary).toMatch(/^#/)
    }
  })

  it('runs an interview step', async () => {
    const { runner } = recordingRunner()
    const step = await nextInterviewStep(runner, {
      kind: 'design-system',
      depth: 'quick',
      context: 'x',
      transcript: [],
    })
    expect(step.done).toBe(false)
  })

  it('treats prose as a reply and maps element-edit unless the caller opts in', async () => {
    const prose = recordingRunner(() => 'Happy to help!')
    expect(await classifyIntent(prose.runner, { project, message: 'hi', selection: '' })).toEqual({
      kind: 'reply',
      text: 'Happy to help!',
    })
    const edit = recordingRunner(() => '{"kind": "element-edit", "request": "bigger"}')
    expect(await classifyIntent(edit.runner, { project, message: 'x', selection: 'el' })).toEqual({
      kind: 'element-variants',
      request: 'bigger',
    })
    expect(
      await classifyIntent(edit.runner, {
        project,
        message: 'x',
        selection: 'el',
        allowElementEdit: true,
      }),
    ).toEqual({ kind: 'element-edit', request: 'bigger' })
    expect(edit.calls[0]!.prompt).not.toContain('element-edit')
    expect(edit.calls[1]!.prompt).toContain('element-edit')
  })

  it('repairs an unknown screen id', async () => {
    const one = { ...project, screens: [screen] }
    const { runner } = recordingRunner(
      () => '{"kind": "edit-screen", "screenId": "scr_nope", "request": "x"}',
    )
    expect(await classifyIntent(runner, { project: one, message: 'x', selection: '' })).toEqual({
      kind: 'edit-screen',
      screenId: 'scr_1',
      request: 'x',
    })
  })
})

describe('reference images and cancellation', () => {
  const images = [{ data: 'aGk=', mediaType: 'image/png' as const }]

  it('sends reference images to the planner and every generation', async () => {
    const { runner, calls } = recordingRunner()
    await generateScreenVariants({ runner, project, screen, request: 'x', count: 2, images })
    expect(calls).toHaveLength(3)
    for (const c of calls) {
      expect(c.images).toEqual(images)
      expect(c.prompt).toContain('The user attached a reference image')
    }
  })

  it('sends images to edits, element variants and design-system options', async () => {
    const html = pricing.variants[0]!.html
    const a = recordingRunner()
    await editScreen({ runner: a.runner, project, html, request: 'x', images })
    const b = recordingRunner()
    await generateElementVariants({
      runner: b.runner,
      project,
      screenHtml: html,
      elementId: 'el_nav001',
      request: 'x',
      count: 1,
      images,
    })
    const c = recordingRunner()
    await generateDesignSystemCandidates({
      runner: c.runner,
      project,
      request: 'x',
      count: 1,
      images,
    })
    for (const call of [...a.calls, ...b.calls, ...c.calls]) expect(call.images).toEqual(images)
    expect(c.calls[0]!.prompt).toContain('Take the palette')
  })

  it('leaves images off when there are none', async () => {
    const { runner, calls } = recordingRunner()
    await generateScreenVariants({ runner, project, screen, request: 'x', count: 1 })
    expect(calls[0]).not.toHaveProperty('images')
    expect(calls[0]!.prompt).not.toContain('reference image')
  })

  it('rejects when cancelled during generation, not just during planning', async () => {
    const ac = new AbortController()
    const runner: AIRunner = async (input) => {
      if (input.prompt.startsWith('Subject:'))
        return '{"variants": [{"name": "A", "idea": "a", "layout": "a", "distinct": "a"}, {"name": "B", "idea": "b", "layout": "b", "distinct": "b"}]}'
      ac.abort()
      throw Object.assign(new Error('Cancelled'), { name: 'AbortError' })
    }
    await expect(
      generateScreenVariants({
        runner,
        project,
        screen,
        request: 'x',
        count: 2,
        signal: ac.signal,
      }),
    ).rejects.toThrow(/Cancelled/)
  })

  it('passes the signal through edits and design-system runs', async () => {
    const ac = new AbortController()
    ac.abort()
    const seen: (AbortSignal | undefined)[] = []
    const runner: AIRunner = async (_i, opts) => {
      seen.push(opts?.signal)
      throw Object.assign(new Error('Cancelled'), { name: 'AbortError' })
    }
    await expect(
      editScreen({ runner, project, html: '<main></main>', request: 'x', signal: ac.signal }),
    ).rejects.toThrow()
    await expect(
      generateDesignSystemCandidates({
        runner,
        project,
        request: 'x',
        count: 2,
        signal: ac.signal,
      }),
    ).rejects.toThrow(/Cancelled/)
    expect(seen.every((s) => s === ac.signal)).toBe(true)
  })
})

describe('chatTurnPrompt', () => {
  it('lists screens and offers element-edit only when asked', () => {
    const base = { project, history: [], message: 'hi', selection: '', imageCount: 1 }
    const off = chatTurnPrompt(base)
    expect(off.system).toContain('"Pricing" (id scr_2, desktop)')
    expect(off.prompt).toContain('The user attached 1 reference image.')
    expect(off.prompt).not.toContain('element-edit')
    expect(chatTurnPrompt({ ...base, allowElementEdit: true }).prompt).toContain(
      '"kind":"element-edit"',
    )
  })
})

describe('component classes', () => {
  it('tells screen prompts to use the design system’s ds-* classes', async () => {
    const { runner, calls } = recordingRunner()
    await generateScreenVariants({ runner, project, screen, request: 'x', count: 1 })
    expect(calls[0]!.system).toContain('ds-btn')
    expect(calls[0]!.system).toContain('ds-card')
    expect(calls[0]!.system).toContain('ds-nav-link')
  })
})

describe('screenshot to screen', () => {
  const images = [{ data: 'aGk=', mediaType: 'image/png' as const }]

  it('rebuilds a screenshot with its device and tags the run', async () => {
    const { runner, calls } = recordingRunner()
    const [r] = await screenFromScreenshot({ runner, project, images, name: 'Inbox' })
    if (r instanceof Error) throw r
    expect(r!.device).toBe('mobile')
    expect(r!.name).toBe('Inbox')
    expect(r!.violations).toEqual([])
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ purpose: 'screenshot', images })
    expect(calls[0]!.prompt).toContain('Rebuild it as closely as possible')
  })

  it('makes faithful, restyled and improved versions', async () => {
    const { runner, calls } = recordingRunner()
    const out = await screenFromScreenshot({ runner, project, images, count: 3 })
    expect(out).toHaveLength(3)
    expect(
      calls.map((c) => /Rebuild it|restyle it fully|improve the layout/.exec(c.prompt)?.[0]),
    ).toEqual(['Rebuild it', 'restyle it fully', 'improve the layout'])
  })

  it('needs an image', async () => {
    const { runner } = recordingRunner()
    await expect(screenFromScreenshot({ runner, project, images: [] })).rejects.toThrow(
      /screenshot/,
    )
  })
})

describe('run purposes', () => {
  it('tags planner, generation and repair runs', async () => {
    const { runner, calls } = recordingRunner((i) =>
      i.prompt.startsWith('Design the screen')
        ? '<screen name="x"><main class="bg-white"><h1>x</h1></main></screen>'
        : undefined,
    )
    await generateScreenVariants({ runner, project, screen, request: 'x', count: 2 })
    expect(calls.map((c) => c.purpose)).toEqual(['plan', 'screen', 'screen', 'repair', 'repair'])
  })
})
