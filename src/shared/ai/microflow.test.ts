import { describe, expect, it } from 'vitest'
import { createMockProvider } from './providers/mock'
import { editScreen, generateMicroflowWays, generateScreenVariants, preferExtend } from './engine'
import type { AIRunInput, AIRunner } from './runner'
import { createDesignSystem } from '../design-system/defaults'
import { getMicroflowTemplate } from '../microflows/templates'
import { parseDvActions } from '../microflows/vocabulary'
import { PROJECT_SCHEMA_VERSION, type Project } from '../types/project'
import type { Screen } from '../types/screen'

const mock = createMockProvider({ delayMs: 0, chunk: 53 })
let n = 0

function recordingRunner() {
  const calls: AIRunInput[] = []
  const runner: AIRunner = async (input, opts) => {
    calls.push(input)
    const r = await mock.run(
      { runId: `m${n++}`, provider: 'mock', ...input },
      () => {},
      opts?.signal ?? new AbortController().signal,
    )
    return r.text
  }
  return { runner, calls }
}

const html = getMicroflowTemplate('variants-picker')!.html
const flow: Screen = {
  id: 'scr_flow',
  name: 'Variants picker',
  kind: 'microflow',
  device: 'custom',
  frame: { x: 0, y: 0, width: 480, height: 360 },
  variants: [
    {
      id: 'var_f1',
      screenId: 'scr_flow',
      label: 'Template',
      html,
      source: { kind: 'manual' },
      status: 'ready',
      createdAt: '',
    },
  ],
  currentVariantId: 'var_f1',
  variantGroups: [],
  createdAt: '',
  updatedAt: '',
}
const project: Project = {
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id: 'prj_flow',
  name: 'Flows',
  onboarded: true,
  designSystem: createDesignSystem(),
  screens: [flow],
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '',
  updatedAt: '',
}

const actionsIn = (s: string) =>
  [...s.matchAll(/data-dv-action="([^"]+)"/g)].flatMap((m) => parseDvActions(m[1]))

describe('Try 3 ways', () => {
  it('asks for one pattern per option and teaches the vocabulary', async () => {
    const { runner, calls } = recordingRunner()
    const out = await generateMicroflowWays({
      runner,
      project,
      screen: flow,
      html,
      request: 'other ways to pick a variant',
      count: 3,
    })
    expect(calls.map((c) => c.purpose)).toEqual(['microflow', 'microflow', 'microflow'])
    expect(calls[0]!.prompt).toMatch(/^Microflow way 1 of 3: Hover overlay/)
    expect(calls[1]!.prompt).toMatch(/^Microflow way 2 of 3: Bottom tabs/)
    expect(calls[2]!.prompt).toMatch(/^Microflow way 3 of 3: Carousel/)
    for (const c of calls) {
      expect(c.prompt).toContain('data-dv-action')
      expect(c.prompt).toContain('other ways to pick a variant')
      expect(c.prompt).toContain('data-dv-name="options"') // the current microflow
    }
    expect(out.every((r) => !(r instanceof Error))).toBe(true)
  })

  it('returns three distinct, working patterns from the mock', async () => {
    const { runner } = recordingRunner()
    const out = await generateMicroflowWays({
      runner,
      project,
      screen: flow,
      html,
      request: '',
      count: 3,
    })
    const ok = out.filter((r) => !(r instanceof Error)) as {
      name?: string
      rationale?: string
      html: string
    }[]
    expect(ok.map((r) => r.name)).toEqual(['Hover overlay', 'Bottom tabs', 'Carousel'])
    expect(new Set(ok.map((r) => r.html)).size).toBe(3)
    for (const r of ok) {
      expect(r.rationale).toBeTruthy()
      expect(actionsIn(r.html).length).toBeGreaterThan(0)
    }
    const verbs = (i: number) => new Set(actionsIn(ok[i]!.html).map((a) => a.verb))
    expect(verbs(2).has('next') && verbs(2).has('prev')).toBe(true)
    expect(ok[0]!.html).toContain('group-hover:flex')
  })

  it('cycles patterns when asked for more than there are and stops on abort', async () => {
    const { runner, calls } = recordingRunner()
    await generateMicroflowWays({
      runner,
      project,
      screen: flow,
      html,
      request: '',
      count: 2,
      patterns: [{ name: 'Only', idea: 'one idea' }],
    })
    expect(calls.map((c) => c.prompt.split('\n')[0])).toEqual([
      'Microflow way 1 of 2: Only',
      'Microflow way 2 of 2: Only',
    ])
    const ac = new AbortController()
    ac.abort()
    await expect(
      generateMicroflowWays({
        runner,
        project,
        screen: flow,
        html,
        request: '',
        count: 3,
        signal: ac.signal,
      }),
    ).rejects.toThrow()
  })
})

describe('microflow frames in other prompts', () => {
  it('generates a microflow frame as an interaction, not a page', async () => {
    const { runner, calls } = recordingRunner()
    const out = await generateScreenVariants({
      runner,
      project,
      screen: { ...flow, currentVariantId: undefined, variants: [] },
      request: 'a dropdown menu',
      count: 1,
    })
    expect(calls.at(-1)!.prompt).toContain('This is a microflow frame (480x360px)')
    const r = out[0]!
    expect(r).not.toBeInstanceOf(Error)
    if (!(r instanceof Error)) expect(actionsIn(r.html).length).toBeGreaterThan(0)
  })

  it('keeps the interaction in a direct edit', async () => {
    const { runner, calls } = recordingRunner()
    await editScreen({
      runner,
      project,
      html,
      request: 'rounder tabs',
      microflow: { width: 480, height: 360 },
    })
    expect(calls[0]!.prompt).toContain('This is a microflow frame')
  })

  it('never turns a request on a microflow into new sections', () => {
    const intent = {
      kind: 'screen-variants' as const,
      screenId: flow.id,
      request: 'add a section below',
    }
    expect(preferExtend(intent, project)).toBe(intent)
  })
})
