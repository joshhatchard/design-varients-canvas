import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, MICROFLOW_SIZE } from '@shared/types'
import type { AIRunInput } from '@shared/ai/runner'
import { getMicroflowTemplate } from '@shared/microflows/templates'

/** All AI goes through the offline mock provider. */
const ai = vi.hoisted(() => ({ prompts: [] as string[] }))
vi.mock('./ai-runner', async () => {
  const { createMockProvider } = await import('@shared/ai/providers/mock')
  const mock = createMockProvider({ delayMs: 0 })
  let n = 0
  return {
    runAI: async (input: AIRunInput, opts?: { signal?: AbortSignal }) => {
      ai.prompts.push(input.prompt)
      const r = await mock.run(
        { runId: `f${n++}`, provider: 'mock', ...input },
        () => {},
        opts?.signal ?? new AbortController().signal,
      )
      return r.text
    },
  }
})

const gen = await import('./generation')
const { useProject, currentVariant } = await import('./project-store')
const { useSettings } = await import('./settings-store')

const screenOf = (id: string) => useProject.getState().project!.screens.find((s) => s.id === id)!

function addFlow(html = getMicroflowTemplate('variants-picker')!.html) {
  return useProject.getState().addScreen({
    name: 'Picker',
    kind: 'microflow',
    device: 'custom',
    size: MICROFLOW_SIZE,
    html,
  })
}

beforeEach(() => {
  ai.prompts = []
  useSettings.setState({ settings: { ...structuredClone(DEFAULT_SETTINGS), variantCount: 5 } })
  useProject.getState().close()
  useProject.getState().newProject('Flows')
})

describe('microflow frames', () => {
  it('are created with their kind, size and starting html in one undo step', () => {
    const id = addFlow()
    const s = screenOf(id)
    expect(s.kind).toBe('microflow')
    expect(s.frame).toMatchObject({ width: 480, height: 360 })
    expect(currentVariant(s)!.html).toContain('select:options')
    useProject.getState().undo()
    expect(useProject.getState().project!.screens).toHaveLength(0)
    // A plain screen has no kind at all (saved files stay as they were).
    const page = useProject.getState().addScreen({ name: 'Page' })
    expect('kind' in screenOf(page)).toBe(false)
  })
})

describe('Try 3 ways', () => {
  it('makes three working patterns side by side, whatever the variant count', async () => {
    const id = addFlow()
    const groupId = await gen.tryMicroflowWays(id)
    const s = screenOf(id)
    const g = s.variantGroups.find((x) => x.id === groupId)!
    expect(g.status).toBe('open')
    expect(g.prompt).toBe(gen.MICROFLOW_WAYS_PROMPT)
    const options = g.variantIds.map((vid) => s.variants.find((v) => v.id === vid)!)
    expect(options.map((v) => v.label)).toEqual(['Hover overlay', 'Bottom tabs', 'Carousel'])
    for (const v of options) {
      expect(v.status).toBe('ready')
      expect(v.rationale).toBeTruthy()
      expect(v.html).toMatch(/data-dv-action="(select|next|prev):/)
      expect(v.html).toContain('data-dv-id=')
    }
  })

  it('picking a way makes it the microflow', async () => {
    const id = addFlow()
    const groupId = (await gen.tryMicroflowWays(id, 'faster to compare'))!
    const g = screenOf(id).variantGroups.find((x) => x.id === groupId)!
    expect(g.prompt).toBe('faster to compare')
    const carousel = g.variantIds[2]!
    gen.applyVariant(id, groupId, carousel)
    const s = screenOf(id)
    expect(s.currentVariantId).toBe(carousel)
    expect(currentVariant(s)!.html).toContain('next:slides')
    expect(s.variantGroups.find((x) => x.id === groupId)!.status).toBe('resolved')
  })

  it('is what variants of a microflow mean, and regenerates as ways', async () => {
    const id = addFlow()
    const first = await gen.generateScreenVariants(id, 'Fresh alternatives')
    expect(ai.prompts.every((p) => p.startsWith('Microflow way'))).toBe(true)
    const again = await gen.regenerateGroup(id, first)
    const s = screenOf(id)
    expect(s.variantGroups.find((x) => x.id === first)!.status).toBe('cancelled')
    expect(s.variantGroups.find((x) => x.id === again)!.variantIds).toHaveLength(3)
  })

  it('retries one way with a pattern the others are not', async () => {
    const id = addFlow()
    const groupId = (await gen.tryMicroflowWays(id))!
    const g = screenOf(id).variantGroups.find((x) => x.id === groupId)!
    ai.prompts = []
    expect(await gen.retryVariant(id, groupId, g.variantIds[0]!)).toBe(true)
    expect(ai.prompts[0]).toMatch(/^Microflow way 1 of 1: Popover menu/)
  })

  it('does nothing for a page or an empty microflow', async () => {
    const page = useProject.getState().addScreen({ name: 'Page', html: '<main>Hi</main>' })
    expect(await gen.tryMicroflowWays(page)).toBeNull()
    const { blankPageHtml } = await import('@shared/html/edit')
    expect(await gen.tryMicroflowWays(addFlow(blankPageHtml()))).toBeNull()
  })
})
