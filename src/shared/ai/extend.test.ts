import { describe, expect, it } from 'vitest'
import { createMockProvider } from './providers/mock'
import { extendScreenVariants, preferExtend, type ChatIntent } from './engine'
import { chatTurnPrompt, extendScreenPrompt } from './prompts'
import type { AIRunner } from './runner'
import { createDesignSystem } from '../design-system/defaults'
import { appendSections } from '../html/sections'
import { PROJECT_SCHEMA_VERSION, type Project } from '../types/project'
import type { Screen } from '../types/screen'

const HERO =
  '<main data-dv-id="el_root01"><section data-dv-id="el_hero01"><h1 data-dv-id="el_h1aaaa">Ship faster</h1></section></main>'

const screen: Screen = {
  id: 'scr_land',
  name: 'Landing',
  device: 'desktop',
  frame: { x: 0, y: 0, width: 1440, height: 1024 },
  variants: [
    {
      id: 'var_hero',
      screenId: 'scr_land',
      label: 'Hero',
      html: HERO,
      source: { kind: 'generate', prompt: 'hero' },
      status: 'ready',
      createdAt: '',
    },
  ],
  currentVariantId: 'var_hero',
  variantGroups: [],
  createdAt: '',
  updatedAt: '',
}
const project: Project = {
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id: 'prj_x',
  name: 'X',
  onboarded: true,
  designSystem: createDesignSystem(),
  screens: [screen],
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '',
  updatedAt: '',
}

const mock = createMockProvider({ delayMs: 0 })
let n = 0
const prompts: string[] = []
const runner: AIRunner = async (input) => {
  prompts.push(input.prompt)
  return (
    await mock.run(
      { runId: `x${n++}`, provider: 'mock', ...input },
      () => {},
      new AbortController().signal,
    )
  ).text
}

describe('extending a screen with new sections', () => {
  it('asks only for the new sections and keeps the hero untouched', async () => {
    const out = await extendScreenVariants({
      runner,
      project,
      screen,
      baseHtml: HERO,
      request: 'add the sections under the hero: features and pricing',
      count: 3,
      repair: false,
    })
    expect(out).toHaveLength(3)
    for (const r of out) {
      expect(r).not.toBeInstanceOf(Error)
      if (r instanceof Error) continue
      expect(r.html).not.toContain('Ship faster')
      const page = appendSections(HERO, r.html)
      expect(page).toContain('el_hero01')
      expect(page.indexOf('Ship faster')).toBeLessThan(page.indexOf('Mock features'))
    }
    const designPrompt = prompts.find((p) => p.includes('<sections name='))!
    expect(designPrompt).toContain('Output ONLY the new sections')
    expect(designPrompt).toContain('Ship faster')
  })

  it('prompt tells the model not to redo the hero', () => {
    const p = extendScreenPrompt({
      project,
      screen,
      currentHtml: HERO,
      request: 'add FAQ',
      direction: 'calm',
    })
    expect(p.prompt).toMatch(/no hero/)
  })
})

describe('preferExtend', () => {
  const sv = (request: string): ChatIntent => ({
    kind: 'screen-variants',
    screenId: 'scr_land',
    request,
  })

  it('routes "add sections below" to extend-screen', () => {
    expect(preferExtend(sv('build the sections underneath the hero'), project).kind).toBe(
      'extend-screen',
    )
    expect(preferExtend(sv('Add a pricing section below'), project).kind).toBe('extend-screen')
    expect(preferExtend(sv('continue the landing page with more sections'), project).kind).toBe(
      'extend-screen',
    )
  })

  it('keeps whole-page requests as screen-variants', () => {
    expect(preferExtend(sv('give me different takes on this page'), project).kind).toBe(
      'screen-variants',
    )
    expect(
      preferExtend(sv('redesign the whole page and add a testimonials section'), project).kind,
    ).toBe('screen-variants')
  })

  it('leaves an empty screen alone (nothing to extend yet)', () => {
    const empty: Project = {
      ...project,
      screens: [{ ...screen, variants: [], currentVariantId: undefined }],
    }
    expect(preferExtend(sv('add the sections below'), empty).kind).toBe('screen-variants')
  })
})

describe('the mock routes "add sections" chat turns (e2e relies on it)', () => {
  it('reads this turn, not the history, and asks for options on the page', async () => {
    const turn = chatTurnPrompt({
      project,
      history: [
        { id: 'm1', role: 'user', content: 'Add a landing page for a design tool', createdAt: '' },
        { id: 'm2', role: 'assistant', content: 'Done.', createdAt: '' },
      ] as unknown as Project['chat'],
      message: 'Build the next sections of the landing page underneath',
      selection: '',
      imageCount: 0,
    })
    const text = await runner(turn)
    const action = JSON.parse(/<action>(.*)<\/action>/.exec(text)![1]!) as ChatIntent
    expect(action).toMatchObject({ kind: 'screen-variants', screenId: 'scr_land' })
    expect(preferExtend(action, project).kind).toBe('extend-screen')
  })
})
