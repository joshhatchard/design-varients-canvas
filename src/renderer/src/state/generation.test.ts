import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/types'
import type { AIRunInput } from '@shared/ai/runner'
import { getElementHtml, listElementIds } from '@shared/html/element-ids'

/** All AI goes through the offline mock provider; tests can make runs fail or hang. */
const ai = vi.hoisted(() => ({
  prompts: [] as string[],
  failWhen: null as null | ((prompt: string, n: number) => boolean),
  hang: false,
  respond: null as null | ((prompt: string) => string | null),
}))

vi.mock('./ai-runner', async () => {
  const { createMockProvider } = await import('@shared/ai/providers/mock')
  const mock = createMockProvider({ delayMs: 0 })
  let n = 0
  return {
    runAI: async (
      input: AIRunInput,
      opts?: { signal?: AbortSignal; onDelta?: (t: string) => void },
    ) => {
      const i = n++
      ai.prompts.push(input.prompt)
      if (ai.hang)
        await new Promise((_, reject) =>
          opts?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Cancelled', 'AbortError')),
          ),
        )
      if (ai.failWhen?.(input.prompt, i)) throw new Error('mock failure')
      const fixed = ai.respond?.(input.prompt)
      if (fixed != null) return fixed
      let text = ''
      const r = await mock.run(
        { runId: `r${i}`, provider: 'mock', ...input },
        (e) => {
          if (e.type === 'delta') {
            text += e.text
            opts?.onDelta?.(text)
          }
        },
        opts?.signal ?? new AbortController().signal,
      )
      return r.text
    },
  }
})

const gen = await import('./generation')
const { useProject, currentVariant } = await import('./project-store')
const { useSettings } = await import('./settings-store')

const BASE = `<main class="bg-background"><header class="p-4"><h1 class="text-xl">Acme</h1></header><section class="p-8"><h2>Hero</h2><button class="bg-primary">Start</button></section></main>`

function setCount(n: number) {
  useSettings.setState({ settings: { ...structuredClone(DEFAULT_SETTINGS), variantCount: n } })
}
const screenOf = (id: string) => useProject.getState().project!.screens.find((s) => s.id === id)!

function elementIdByTag(html: string, tag: string) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  return doc.querySelector(tag)!.getAttribute('data-dv-id') as `el_${string}`
}

beforeEach(async () => {
  ai.prompts = []
  ai.failWhen = null
  ai.hang = false
  ai.respond = null
  setCount(3)
  useProject.getState().close()
  useProject.getState().newProject('Test')
})

async function normalisedBase() {
  const { normalizeScreenHtml } = await import('@shared/html/element-ids')
  const st = useProject.getState()
  const screenId = st.addScreen({ name: 'Landing' })
  const baseId = st.commitVariant(screenId, {
    label: 'Base',
    html: normalizeScreenHtml(BASE),
    source: { kind: 'manual' },
  })
  return { screenId, baseId, html: screenOf(screenId).variants[0]!.html }
}

describe('variant count', () => {
  it('defaults to 3 and follows settings, clamped to 1..8', async () => {
    expect(gen.getVariantCount()).toBe(3)
    setCount(5)
    expect(gen.getVariantCount()).toBe(5)
    setCount(0)
    expect(gen.getVariantCount()).toBe(1)
    setCount(40)
    expect(gen.getVariantCount()).toBe(8)
  })

  it('makes as many page variants as the setting says', async () => {
    setCount(4)
    const id = useProject.getState().addScreen({ name: 'Pricing' })
    await gen.generateScreenVariants(id, 'pricing page')
    const s = screenOf(id)
    expect(s.variantGroups[0]!.variantIds).toHaveLength(4)
    expect(s.variants.every((v) => v.status === 'ready' && listElementIds(v.html).length > 0)).toBe(
      true,
    )
    expect(s.variantGroups[0]!.status).toBe('open')
  })
})

describe('page variants', () => {
  it('keeps going when one run fails, and marks the group failed when all do', async () => {
    let calls = 0
    ai.failWhen = () => calls++ === 1
    const id = useProject.getState().addScreen({ name: 'A' })
    await gen.generateScreenVariants(id, 'x')
    const statuses = screenOf(id).variants.map((v) => v.status)
    expect(statuses.filter((s) => s === 'error')).toHaveLength(1)
    expect(screenOf(id).variantGroups[0]!.status).toBe('open')

    ai.failWhen = () => true
    const g2 = await gen.generateScreenVariants(id, 'y')
    expect(screenOf(id).variantGroups.find((g) => g.id === g2)!.status).toBe('error')
  })

  it('cancels a running group', async () => {
    ai.hang = true
    const id = useProject.getState().addScreen({ name: 'A' })
    const p = gen.generateScreenVariants(id, 'x')
    const groupId = screenOf(id).variantGroups[0]!.id
    expect(screenOf(id).variantGroups[0]!.status).toBe('generating')
    gen.cancelGroup(groupId)
    await p
    const s = screenOf(id)
    expect(s.variantGroups[0]!.status).toBe('cancelled')
    expect(s.variants.every((v) => v.status === 'error' && v.error === 'Cancelled')).toBe(true)
  })
})

describe('element and section variants', () => {
  it('swaps only the element subtree and keeps its id', async () => {
    const { screenId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const groupId = await gen.generateElementVariants(screenId, btn, 'rounder')
    const s = screenOf(screenId)
    const g = s.variantGroups.find((x) => x.id === groupId)!
    expect(g.scope).toEqual({ kind: 'element', elementId: btn })
    for (const id of g.variantIds) {
      const v = s.variants.find((x) => x.id === id)!
      expect(v.status).toBe('ready')
      expect(getElementHtml(v.html, btn)).toContain('Mock button')
      // everything outside the subtree is untouched
      const h1 = elementIdByTag(html, 'h1')
      expect(getElementHtml(v.html, h1)).toBe(getElementHtml(html, h1))
    }
  })

  it('returns null for an element that is not on the screen', async () => {
    const { screenId } = await normalisedBase()
    expect(await gen.generateElementVariants(screenId, 'el_missing1', 'x')).toBeNull()
  })

  it('drops a picked option straight in when the screen has not changed', async () => {
    const { screenId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const groupId = (await gen.generateElementVariants(screenId, btn, ''))!
    const optionId = screenOf(screenId).variantGroups[0]!.variantIds[1]!
    expect(gen.applyVariant(screenId, groupId, optionId)).toBe(optionId)
    const s = screenOf(screenId)
    expect(s.currentVariantId).toBe(optionId)
    expect(s.variantGroups[0]!.status).toBe('resolved')
    expect(s.variantGroups[0]!.chosenVariantId).toBe(optionId)
  })

  it('merges a picked option into the current version if the screen changed since', async () => {
    const { screenId, baseId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const h1 = elementIdByTag(html, 'h1')
    const groupId = (await gen.generateElementVariants(screenId, btn, ''))!
    const optionId = screenOf(screenId).variantGroups[0]!.variantIds[0]!
    // The user edits the heading while the options are open.
    useProject.getState().commitVariant(screenId, {
      label: 'Edited',
      html: html.replace('>Acme<', '>Acme Pro<'),
      source: { kind: 'edit', prompt: 'rename', parentVariantId: baseId as `var_${string}` },
    })
    const newId = gen.applyVariant(screenId, groupId, optionId)!
    expect(newId).not.toBe(optionId)
    const cur = currentVariant(screenOf(screenId))!
    expect(cur.id).toBe(newId)
    expect(getElementHtml(cur.html, h1)).toContain('Acme Pro')
    expect(getElementHtml(cur.html, btn)).toContain('Mock button')
    expect(screenOf(screenId).variantGroups[0]!.chosenVariantId).toBe(optionId)
  })
})

describe('more like this', () => {
  it('makes close siblings of a page variant and replaces the open group', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    const first = await gen.generateScreenVariants(id, 'landing')
    const pickId = screenOf(id).variantGroups[0]!.variantIds[2]!
    ai.prompts = []
    const g = (await gen.moreLikeThis(id, pickId))!
    const s = screenOf(id)
    expect(s.variantGroups.find((x) => x.id === first)!.status).toBe('cancelled')
    const group = s.variantGroups.find((x) => x.id === g)!
    expect(group.status).toBe('open')
    expect(group.prompt.startsWith(gen.MORE_LIKE_PREFIX)).toBe(true)
    expect(group.variantIds).toHaveLength(3)
    for (const vid of group.variantIds) {
      const v = s.variants.find((x) => x.id === vid)!
      expect(v.source).toMatchObject({ kind: 'edit', parentVariantId: pickId })
    }
    expect(ai.prompts.every((p) => p.includes('close sibling'))).toBe(true)
    // each sibling gets a different nudge
    expect(new Set(ai.prompts).size).toBe(3)
  })

  it('keeps element options scoped to the element', async () => {
    const { screenId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    await gen.generateElementVariants(screenId, btn, '')
    const opt = screenOf(screenId).variantGroups[0]!.variantIds[0]!
    ai.prompts = []
    const g = (await gen.moreLikeThis(screenId, opt))!
    const group = screenOf(screenId).variantGroups.find((x) => x.id === g)!
    expect(group.scope).toEqual({ kind: 'element', elementId: btn })
    expect(ai.prompts.every((p) => p.includes('More like this version'))).toBe(true)
  })
})

describe('stopping variants of a variant', () => {
  it('brings back the options they were made from, and lets those be dismissed', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    const first = await gen.generateScreenVariants(id, 'landing')
    ai.hang = true
    const p = gen.moreLikeThis(id, screenOf(id).variantGroups[0]!.variantIds[0]!)
    const second = screenOf(id).variantGroups[1]!.id
    gen.dismissGroup(id, second)
    await p
    const status = (g: string) => screenOf(id).variantGroups.find((x) => x.id === g)!.status
    expect(status(second)).toBe('cancelled')
    expect(status(first)).toBe('open')
    gen.dismissGroup(id, first)
    expect(status(first)).toBe('cancelled')
  })

  it('brings them back when the new ones fail too', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    await gen.generateScreenVariants(id, 'landing')
    ai.failWhen = () => true
    await gen.moreLikeThis(id, screenOf(id).variantGroups[0]!.variantIds[0]!)
    expect(screenOf(id).variantGroups.map((g) => g.status)).toEqual(['open', 'error'])
  })
})

describe('remix', () => {
  it('makes new page options from the liked parts, and can be regenerated', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    const first = await gen.generateScreenVariants(id, 'landing')
    const [a, b] = screenOf(id).variantGroups[0]!.variantIds
    ai.prompts = []
    const g = (await gen.remixVariants(id, first, [
      { variantId: a!, keep: 'the hero' },
      { variantId: b!, keep: 'the calm colours' },
    ]))!
    const groups = screenOf(id).variantGroups
    expect(groups.map((x) => x.status)).toEqual(['cancelled', 'open'])
    expect(groups[1]!.prompt).toMatch(/^Remix of/)
    // The planner and all three runs know what to keep.
    expect(ai.prompts).toHaveLength(4)
    expect(
      ai.prompts.every((p) => p.includes('keep: the hero') && p.includes('keep: the calm colours')),
    ).toBe(true)

    ai.prompts = []
    await gen.regenerateGroup(id, g)
    expect(ai.prompts).toHaveLength(4)
    expect(ai.prompts.every((p) => p.includes('keep: the hero'))).toBe(true)
  })

  it('remixes only the element for element options, and needs two of them', async () => {
    const { screenId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const first = (await gen.generateElementVariants(screenId, btn, ''))!
    const [a, b] = screenOf(screenId).variantGroups[0]!.variantIds
    expect(await gen.remixVariants(screenId, first, [{ variantId: a!, keep: 'x' }])).toBeNull()
    const g = await gen.remixVariants(screenId, first, [
      { variantId: a!, keep: 'shape' },
      { variantId: b!, keep: 'colour' },
    ])
    const group = screenOf(screenId).variantGroups.find((x) => x.id === g)!
    expect(group.scope).toEqual({ kind: 'element', elementId: btn })
    const made = screenOf(screenId).variants.find((v) => v.id === group.variantIds[0])!
    expect(made.status).toBe('ready')
    expect(made.html).toContain('Hero')
    expect(getElementHtml(made.html, btn)).toContain('Mock button')
  })
})

describe('regenerate, dismiss, reopen, restore', () => {
  it('regenerates with the same request and keeps the old group in history', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    const g1 = await gen.generateScreenVariants(id, 'landing')
    const g2 = (await gen.regenerateGroup(id, g1))!
    const s = screenOf(id)
    expect(g2).not.toBe(g1)
    expect(s.variantGroups.find((g) => g.id === g1)!.status).toBe('cancelled')
    expect(s.variantGroups.find((g) => g.id === g2)!.prompt).toBe('landing')
  })

  it('regenerates element options against the current version', async () => {
    const { screenId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const g1 = (await gen.generateElementVariants(screenId, btn, 'pill'))!
    const g2 = (await gen.regenerateGroup(screenId, g1))!
    const group = screenOf(screenId).variantGroups.find((g) => g.id === g2)!
    expect(group.scope).toEqual({ kind: 'element', elementId: btn })
    expect(group.prompt).toBe('pill')
  })

  it('dismisses, reopens and restores', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    const g1 = await gen.generateScreenVariants(id, 'one')
    const [a, b] = screenOf(id).variantGroups[0]!.variantIds
    gen.applyVariant(id, g1, a!)
    gen.dismissGroup(id, g1) // picked groups stay picked
    expect(screenOf(id).variantGroups[0]!.status).toBe('resolved')

    const g2 = await gen.generateScreenVariants(id, 'two')
    gen.dismissGroup(id, g2)
    expect(screenOf(id).variantGroups[1]!.status).toBe('cancelled')

    expect(gen.reopenGroup(id, g1)).toBe(true)
    expect(screenOf(id).variantGroups[0]!.status).toBe('open')

    expect(gen.restoreVariant(id, b!)).toBe(true)
    expect(screenOf(id).currentVariantId).toBe(b)
  })
})

describe('direct edits', () => {
  it('keeps element ids when the model drops them', async () => {
    const { screenId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const stripped = html.replace(/ data-dv-id="[^"]*"/g, '').replace('>Start<', '>Begin<')
    ai.respond = () => `<screen name="Edited" rationale="r">${stripped}</screen>`
    await gen.editScreen(screenId, 'rename the button')
    const cur = currentVariant(screenOf(screenId))!
    expect(cur.label).toBe('Edited')
    expect(getElementHtml(cur.html, btn)).toContain('Begin')
  })
})

describe('caller options: Stop and reference images', () => {
  const image = { mediaType: 'image/png', data: 'aGk=' } as never

  it("cancels a variant group when the caller's signal aborts", async () => {
    ai.hang = true
    const id = useProject.getState().addScreen({ name: 'A' })
    const stop = new AbortController()
    const p = gen.generateScreenVariants(id, 'x', { signal: stop.signal })
    stop.abort()
    await p
    expect(screenOf(id).variantGroups[0]!.status).toBe('cancelled')
  })

  it('cancels straight away when the signal is already aborted', async () => {
    const { screenId, html } = await normalisedBase()
    const stop = new AbortController()
    stop.abort()
    const g = (await gen.generateElementVariants(screenId, elementIdByTag(html, 'button'), '', {
      signal: stop.signal,
    }))!
    expect(screenOf(screenId).variantGroups.find((x) => x.id === g)!.status).toBe('cancelled')
  })

  it('passes images and the signal to the engine', async () => {
    const engine = await import('@shared/ai/engine')
    const edit = vi.spyOn(engine, 'editScreen')
    const variants = vi.spyOn(engine, 'generateScreenVariants')
    const { screenId } = await normalisedBase()
    const stop = new AbortController()
    await gen.editScreen(screenId, 'tweak', { images: [image], signal: stop.signal })
    expect(edit.mock.calls[0]![0]).toMatchObject({ images: [image], signal: stop.signal })
    await gen.generateScreenVariants(screenId, 'more', { images: [image] })
    expect(variants.mock.calls[0]![0]).toMatchObject({ images: [image] })
    edit.mockRestore()
    variants.mockRestore()
  })

  it('stops a direct edit and design-system variants', async () => {
    const { screenId, html } = await normalisedBase()
    const stop = new AbortController()
    ai.hang = true
    const edit = gen.editScreen(screenId, 'tweak', { signal: stop.signal })
    const ds = gen.generateDesignSystemVariants('warmer', undefined, { signal: stop.signal })
    stop.abort()
    await expect(edit).rejects.toThrow()
    await expect(ds).rejects.toThrow()
    expect(currentVariant(screenOf(screenId))!.html).toBe(html)
    const group = useProject.getState().project!.designSystem.variantGroups.at(-1)!
    expect(group.status).toBe('error')
    expect(group.error).toBe('Stopped')
  })
})

describe('one option again, and keeping every option', () => {
  it('regenerates one option in place, asking it to differ from its siblings', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    const g = await gen.generateScreenVariants(id, 'landing')
    const target = screenOf(id).variantGroups[0]!.variantIds[1]!
    ai.prompts = []
    expect(await gen.retryVariant(id, g, target)).toBe(true)
    const s = screenOf(id)
    expect(s.variantGroups[0]!.variantIds).toHaveLength(3)
    expect(s.variants.find((v) => v.id === target)!.status).toBe('ready')
    expect(s.variantGroups[0]!.status).toBe('open')
    expect(ai.prompts.some((p) => p.includes('clearly different from these options'))).toBe(true)
  })

  it('keeps every page option as its own screen', async () => {
    const id = useProject.getState().addScreen({ name: 'Pricing' })
    const g = await gen.generateScreenVariants(id, 'pricing')
    const ids = gen.keepAllAsPages(id, g)
    expect(ids).toHaveLength(3)
    const names = useProject.getState().project!.screens.map((s) => s.name)
    expect(names).toEqual(['Pricing', 'Pricing A', 'Pricing B', 'Pricing C'])
    expect(currentVariant(screenOf(ids[0]!))!.html.length).toBeGreaterThan(0)
    expect(screenOf(id).variantGroups[0]!.status).toBe('resolved')
  })

  it('saves chosen options as frames that overlap nothing, at the original size', async () => {
    const { screenId } = await normalisedBase()
    const st = useProject.getState()
    st.addScreen({ name: 'Right', at: { x: 1600, y: 0 } })
    st.addScreen({ name: 'Last, but on the left', at: { x: -1600, y: 0 } })
    st.updateScreen(screenId, { device: 'custom', frame: { x: 0, y: 0, width: 700, height: 500 } })
    const g = await gen.generateScreenVariants(screenId, 'x')
    const [a, , c] = screenOf(screenId).variantGroups[0]!.variantIds
    const ids = gen.keepVariantsAsFrames(screenId, g, [c!, a!])
    expect(ids.map((id) => screenOf(id).name)).toEqual(['Landing A', 'Landing C'])
    expect(screenOf(ids[0]!).frame).toMatchObject({ width: 700, height: 500 })
    const frames = useProject.getState().project!.screens.map((s) => s.frame)
    const sorted = [...frames].sort((p, q) => p.x - q.x)
    sorted.slice(1).forEach((f, i) => {
      expect(f.x).toBeGreaterThan(sorted[i]!.x + sorted[i]!.width)
    })
  })

  it('gives the first chosen option to a screen with no version yet', async () => {
    const id = useProject.getState().addScreen({ name: 'Pricing' })
    const g = await gen.generateScreenVariants(id, 'pricing')
    const [a, b] = screenOf(id).variantGroups[0]!.variantIds
    const ids = gen.keepVariantsAsFrames(id, g, [a!, b!])
    expect(ids).toHaveLength(2)
    expect(ids[0]).toBe(id)
    expect(screenOf(id).currentVariantId).toBe(a)
    const names = useProject.getState().project!.screens.map((s) => s.name)
    expect(names).toEqual(['Pricing', 'Pricing B'])
  })

  it('keeps later page changes when saving element options as frames', async () => {
    const { screenId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const g = (await gen.generateElementVariants(screenId, btn, 'rounder'))!
    useProject.getState().commitVariant(screenId, {
      label: 'Edited',
      html: html.replace('Hero', 'New hero'),
      source: { kind: 'manual' },
    })
    const s = screenOf(screenId)
    const chosen = s.variantGroups[0]!.variantIds.slice(0, 2)
    const ids = gen.keepVariantsAsFrames(screenId, g, chosen)
    expect(ids).toHaveLength(2)
    ids.forEach((id, i) => {
      const saved = currentVariant(screenOf(id))!.html
      const option = s.variants.find((v) => v.id === chosen[i])!.html
      expect(saved).toContain('New hero')
      expect(getElementHtml(saved, btn)).toBe(getElementHtml(option, btn))
    })
  })
})

describe('element edits', () => {
  it('applies small edits to the selected element only, as a new version', async () => {
    const { screenId, baseId, html } = await normalisedBase()
    const btn = elementIdByTag(html, 'button')
    const h1 = elementIdByTag(html, 'h1')
    ai.respond = (p) =>
      p.includes('{"ops"')
        ? JSON.stringify({ ops: [{ op: 'text', id: btn, value: 'Sign up' }] })
        : null
    const id = (await gen.editElement(screenId, btn, 'say Sign up'))!
    const cur = currentVariant(screenOf(screenId))!
    expect(cur.id).toBe(id)
    expect(cur.source).toMatchObject({ kind: 'edit', parentVariantId: baseId })
    expect(getElementHtml(cur.html, btn)).toContain('Sign up')
    expect(getElementHtml(cur.html, h1)).toBe(getElementHtml(html, h1))
    expect(cur.label).toBe('Edit: say Sign up')
  })

  it('returns null for an element that is not on the screen', async () => {
    const { screenId } = await normalisedBase()
    expect(await gen.editElement(screenId, 'el_missing1', 'x')).toBeNull()
  })
})

describe('mix', () => {
  it('builds a new version from sections of two options and closes the group', async () => {
    const id = useProject.getState().addScreen({ name: 'A' })
    const st = useProject.getState()
    const { groupId, variantIds } = st.startVariantGroup({
      screenId: id,
      scope: { kind: 'screen' },
      prompt: 'p',
      count: 2,
      source: () => ({ kind: 'generate', prompt: 'p' }),
    })
    const pages = [
      '<main><header>Nav A</header><section><h1>Hero A</h1></section><section><h2>Pricing A</h2></section></main>',
      '<main><header>Nav B</header><section><h1>Hero B</h1></section><section><h2>Pricing B</h2></section></main>',
    ]
    variantIds.forEach((v, i) =>
      st.updateVariant(id, v, { status: 'ready', label: `Option ${i}`, html: pages[i]! }),
    )
    st.setGroupStatus(id, groupId, 'open')
    const [a, b] = variantIds as [`var_${string}`, `var_${string}`]
    const mixed = (await gen.mixVariants(
      id,
      [
        { variantId: a, index: 0 },
        { variantId: a, index: 1 },
        { variantId: b, index: 2 },
      ],
      { groupId, letters: { [a]: 'A', [b]: 'B' } },
    ))!
    const cur = currentVariant(screenOf(id))!
    expect(cur.id).toBe(mixed)
    expect(cur.label).toBe('Mix of A + B')
    expect(cur.rationale).toBe('Header from A, Hero from A, Pricing B from B')
    expect(cur.html).toContain('Hero A')
    expect(cur.html).toContain('Pricing B')
    expect(cur.html).not.toContain('Pricing A')
    expect(screenOf(id).variantGroups[0]!.status).toBe('resolved')
  })

  it('refuses picks that point at nothing', async () => {
    const { screenId, baseId } = await normalisedBase()
    expect(
      await gen.mixVariants(screenId, [{ variantId: baseId as `var_${string}`, index: 9 }]),
    ).toBeNull()
  })
})

describe('extendScreenVariants (add sections to a page)', () => {
  it('keeps the current page and makes options only for the new sections', async () => {
    const { screenId, baseId } = await normalisedBase()
    const before = currentVariant(screenOf(screenId))!.html
    const heroId = elementIdByTag(before, 'section')
    const groupId = await gen.extendScreenVariants(
      screenId,
      'add features and pricing below the hero',
    )
    const screen = screenOf(screenId)
    const group = screen.variantGroups.find((g) => g.id === groupId)!
    expect(group.status).toBe('open')
    expect(group.variantIds).toHaveLength(3)
    for (const id of group.variantIds) {
      const v = screen.variants.find((x) => x.id === id)!
      expect(v.status).toBe('ready')
      // The existing hero is still there, same element id, same content, first.
      expect(getElementHtml(v.html, heroId)).toBe(getElementHtml(before, heroId))
      expect(v.html.indexOf('Hero')).toBeLessThan(v.html.indexOf('Mock features'))
      expect(v.source).toMatchObject({ kind: 'edit', parentVariantId: baseId })
    }
    // The model was never asked to redesign the whole screen.
    expect(ai.prompts.some((p) => p.includes('<screen name='))).toBe(false)
    expect(ai.prompts.some((p) => p.includes('<sections name='))).toBe(true)
  })

  it('falls back to whole-screen variants on an empty screen', async () => {
    const screenId = useProject.getState().addScreen({ name: 'Empty' })
    await gen.extendScreenVariants(screenId, 'add a hero')
    expect(ai.prompts.some((p) => p.includes('<screen name='))).toBe(true)
  })
})
