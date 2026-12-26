import { describe, expect, it } from 'vitest'
import { createMockProvider } from './providers/mock'
import {
  editScreen,
  generateMicroflowWays,
  generateScreenVariants,
  pickMicroflow,
  preferExtend,
} from './engine'
import type { AIRunInput, AIRunner } from './runner'
import { createDesignSystem } from '../design-system/defaults'
import { getMicroflowTemplate } from '../microflows/templates'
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

/** The data-part hooks a script looks up, and whether the html has each. */
const hooksIn = (script: string) => [
  ...new Set([...script.matchAll(/data-part="([a-z-]+)"/g)].map((m) => m[1]!)),
]

describe('Try 3 ways', () => {
  it('asks for one working prototype per pattern', async () => {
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
      expect(c.prompt).toContain('working mini prototype')
      expect(c.prompt).toContain('pointer events')
      expect(c.prompt).toContain('prefers-reduced-motion')
      expect(c.prompt).toContain('```js')
      expect(c.prompt).toContain('data-part')
      expect(c.prompt).not.toContain('data-dv-action="VERB:NAME"') // the template uses no vocabulary
      expect(c.prompt).toContain('other ways to pick a variant')
      expect(c.prompt).toContain('data-part="tab"') // the current microflow
    }
    expect(out.every((r) => !(r instanceof Error))).toBe(true)
  })

  it('returns three distinct prototypes (html + script) from the mock', async () => {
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
      script?: string
    }[]
    expect(ok.map((r) => r.name)).toEqual(['Hover overlay', 'Bottom tabs', 'Carousel'])
    expect(new Set(ok.map((r) => r.html)).size).toBe(3)
    for (const r of ok) {
      expect(r.rationale).toBeTruthy()
      expect(r.script).toBeTruthy()
      // The script never ends up in the html, and every hook it uses is there.
      expect(r.html).not.toMatch(/<script|```/)
      for (const hook of hooksIn(r.script!)) expect(r.html).toContain(`data-part="${hook}"`)
    }
    expect(ok[0]!.script).toContain('pointerenter')
    expect(ok[1]!.script).toContain('indicator')
    expect(ok[2]!.script).toMatch(/pointerdown[\s\S]*pointermove[\s\S]*pointerup/)
    expect(ok[2]!.script).toContain('setPointerCapture')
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
    expect(calls.at(-1)!.prompt).toContain('```js')
    const r = out[0]!
    expect(r).not.toBeInstanceOf(Error)
    if (!(r instanceof Error)) expect(r.script).toContain('data-part')
  })

  it('keeps the interaction in a direct edit', async () => {
    const { runner, calls } = recordingRunner()
    const r = await editScreen({
      runner,
      project,
      html,
      request: 'rounder tabs',
      microflow: { width: 480, height: 360 },
      script: 'const marker = "current script"',
    })
    expect(calls[0]!.prompt).toContain('This is a microflow frame')
    expect(calls[0]!.prompt).toContain('const marker = "current script"')
    expect(r.script).toBeTruthy()
  })

  it('teaches the old vocabulary only to a microflow that still uses it', async () => {
    const { runner, calls } = recordingRunner()
    const legacy = '<main><button data-dv-action="toggle:menu">Menu</button></main>'
    await editScreen({
      runner,
      project,
      html: legacy,
      request: 'make it a drawer',
      microflow: { width: 480, height: 360 },
    })
    expect(calls[0]!.prompt).toContain('data-dv-action="VERB:NAME"')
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

describe('pickMicroflow', () => {
  const screen = '<screen name="Tabs" rationale="Quick."><main data-part="root">Hi</main></screen>'

  it('takes the ```js block after the screen block as the script', () => {
    const r = pickMicroflow(`${screen}\n\n\`\`\`js\nconst a = 1\n\`\`\``)!
    expect(r.html).toBe('<main data-part="root">Hi</main>')
    expect(r.script).toBe('const a = 1')
    expect(r.name).toBe('Tabs')
  })

  it('accepts a <script> inside the block, keeping it out of the html', () => {
    const r = pickMicroflow(
      '<screen name="X"><main>Hi</main><script>document.title = "x"</script></screen>',
    )!
    expect(r.html).toBe('<main>Hi</main>')
    expect(r.script).toBe('document.title = "x"')
  })

  it('falls back to html only', () => {
    const r = pickMicroflow(screen)!
    expect(r.html).toContain('Hi')
    expect(r.script).toBeUndefined()
    // Loose fenced html with a js fence still splits.
    const loose = pickMicroflow('```html\n<main>Loose</main>\n```\n```js\nlet b = 2\n```')!
    expect(loose.html).toBe('<main>Loose</main>')
    expect(loose.script).toBe('let b = 2')
  })
})
