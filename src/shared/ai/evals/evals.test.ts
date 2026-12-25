import { describe, expect, it } from 'vitest'
import { createDesignSystem } from '../../design-system/defaults'
import { PROJECT_SCHEMA_VERSION, type Project } from '../../types/project'
import type { Screen } from '../../types/screen'
import { replaceElement } from '../../html/element-ids'
import { createMockProvider } from '../providers/mock'
import type { AIRunInput, AIRunner } from '../runner'
import {
  generateDesignSystemCandidates,
  generateElementVariants,
  generateScreenVariants,
} from '../engine'
import {
  chatTurnPrompt,
  designSystemPrompt,
  directEditPrompt,
  elementVariantPrompt,
  planVariantsPrompt,
  screenVariantPrompt,
  screenshotToScreenPrompt,
} from '../prompts'
import { ELEMENT_BASE, ELEMENT_FIXTURES, SCREEN_FIXTURES, SYSTEM_FIXTURES } from './fixtures'
import { contrastRatio, rootCount, scoreDesignSystem, scoreScreen } from './quality'

/**
 * Eval set: each fixture response goes through the real engine pipeline
 * (parse → sanitise → token check → one repair, answered by the offline mock)
 * and the result is scored. A prompt or parser change that lowers a score
 * below its expectation fails here, with the failed checks in the message.
 */

const mock = createMockProvider({ delayMs: 0 })
const mockRun = async (input: AIRunInput) =>
  (
    await mock.run(
      { runId: 'm', provider: 'mock', ...input },
      () => {},
      new AbortController().signal,
    )
  ).text

/** Answers generations with the fixture, everything else (planner, repair) with the mock. */
function fixtureRunner(response: string, isGeneration: (p: string) => boolean): AIRunner {
  return async (input) => (isGeneration(input.prompt) ? response : mockRun(input))
}

const screen: Screen = {
  id: 'scr_1',
  name: 'Home',
  device: 'desktop',
  frame: { x: 0, y: 0, width: 1440, height: 1024 },
  variants: [],
  variantGroups: [],
  createdAt: '',
  updatedAt: '',
}
const project: Project = {
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id: 'prj_1',
  name: 'Ledgerly',
  onboarded: true,
  designSystem: createDesignSystem(),
  screens: [screen],
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '',
  updatedAt: '',
}
const tokens = project.designSystem.tokens

describe('eval: page generation', () => {
  it.each(SCREEN_FIXTURES.map((f) => [f.id, f] as const))('%s', async (_id, f) => {
    const runner = fixtureRunner(f.response, (p) => p.startsWith('Design the screen'))
    const [r] = await generateScreenVariants({
      runner,
      project,
      screen,
      request: 'landing page',
      count: 1,
    })
    if (f.expect === 'error') {
      expect(r).toBeInstanceOf(Error)
      return
    }
    if (r instanceof Error) throw r
    const q = scoreScreen(r!.html, { tokens, kind: 'page' })
    expect(q.score, `${f.note}: failed ${q.failed.join(', ')}`).toBeGreaterThanOrEqual(f.expect)
    expect(r!.violations).toEqual([])
  })
})

describe('eval: section (element) generation', () => {
  it.each(ELEMENT_FIXTURES.map((f) => [f.id, f] as const))('%s', async (_id, f) => {
    const runner = fixtureRunner(f.response, (p) => p.startsWith('Full screen for context'))
    const [r] = await generateElementVariants({
      runner,
      project,
      screenHtml: ELEMENT_BASE.screen,
      elementId: ELEMENT_BASE.elementId,
      request: 'try a different nav',
      count: 1,
    })
    if (f.expect === 'error') {
      expect(r).toBeInstanceOf(Error)
      return
    }
    if (r instanceof Error) throw r
    // Score the element as the app will use it: swapped into the screen.
    const merged = replaceElement(ELEMENT_BASE.screen, ELEMENT_BASE.elementId, r!.html)
    const q = scoreScreen(r!.html, { tokens, kind: 'element' })
    expect(q.score, `${f.note}: failed ${q.failed.join(', ')}`).toBeGreaterThanOrEqual(f.expect)
    expect(merged).toContain(`data-dv-id="${ELEMENT_BASE.elementId}"`)
    expect(merged).toContain('data-dv-id="el_hero01"')
  })
})

describe('eval: design-system generation', () => {
  it.each(SYSTEM_FIXTURES.map((f) => [f.id, f] as const))('%s', async (_id, f) => {
    const runner = fixtureRunner(f.response(tokens), (p) => p.startsWith('Product brief:'))
    const [c] = await generateDesignSystemCandidates({
      runner,
      project,
      request: 'warmer',
      section: f.section,
      count: 1,
    })
    if (c instanceof Error) throw c
    const q = scoreDesignSystem(c!, tokens, f.section)
    if (f.bad) {
      expect(q.score, `${f.note} should be caught`).toBeLessThan(f.expect)
      for (const id of f.mustFail ?? []) expect(q.failed).toContain(id)
    } else {
      expect(q.score, `${f.note}: failed ${q.failed.join(', ')}`).toBeGreaterThanOrEqual(f.expect)
    }
  })

  it('the offline mock keeps its systems readable', () => {
    expect(contrastRatio('#ffffff', '#0a0a0b')).toBeGreaterThan(15)
    expect(contrastRatio('oklch(0.5 0.1 20)', '#fff')).toBeNull()
  })
})

describe('eval: prompts carry the rules that matter', () => {
  const prompts = {
    screen: screenVariantPrompt({ project, screen, request: 'x', direction: 'clean' }),
    element: elementVariantPrompt({
      project,
      screenHtml: ELEMENT_BASE.screen,
      elementHtml: '<nav></nav>',
      request: 'x',
      direction: 'clean',
    }),
    edit: directEditPrompt({
      project,
      screenHtml: ELEMENT_BASE.screen,
      elementHtml: '<nav></nav>',
      elementId: 'el_nav001',
      request: 'x',
    }),
    screenshot: screenshotToScreenPrompt({ project, name: 'x', mode: 'faithful', imageCount: 1 }),
  }

  it.each(Object.entries(prompts))(
    '%s prompt: token rules, component classes, accessibility',
    (_k, p) => {
      expect(p.system).toContain('ONLY these token names')
      expect(p.system).toContain('ds-btn')
      expect(p.system).toMatch(/every img has a specific alt/)
      expect(p.system).toContain('No lorem ipsum')
      expect(p.system).toContain('Preserve every existing data-dv-id')
    },
  )

  it('screen prompts adapt to the device', () => {
    const phone = screenVariantPrompt({
      project,
      screen: { ...screen, device: 'mobile' },
      request: 'x',
      direction: 'clean',
    })
    expect(phone.prompt).toContain('This is a phone screen')
    expect(prompts.screen.prompt).toContain('This is a desktop screen')
  })

  it('keeps the shared system prompt within budget (cost and cache)', () => {
    // About 2,000 tokens; every variant run sends it.
    expect(prompts.screen.system.length).toBeLessThan(8000)
    expect(new Set(Object.values(prompts).map((p) => p.system)).size).toBe(1)
  })

  it('other prompts state their output contract', () => {
    expect(
      planVariantsPrompt({ project, target: 'screen', subject: 's', request: 'r', count: 3 })
        .prompt,
    ).toContain('{"variants"')
    expect(designSystemPrompt({ project, request: 'r', direction: 'd' }).prompt).toContain(
      '"tokens"',
    )
    expect(
      chatTurnPrompt({ project, history: [], message: 'hi', selection: '', imageCount: 0 }).prompt,
    ).toContain('<action>')
  })
})

describe('quality scorer', () => {
  it('counts roots', () => {
    expect(rootCount('<main><img src="x"><br/></main>')).toBe(1)
    expect(rootCount('<div></div><div></div>')).toBe(2)
  })

  it('names what is wrong', () => {
    const q = scoreScreen(
      '<div style="color:red"><img src="https://evil.example/x.png"><button></button>Lorem ipsum</div>',
      {
        tokens,
        kind: 'page',
      },
    )
    expect(q.failed).toEqual(
      expect.arrayContaining([
        'no-inline-style',
        'img-alt',
        'img-hosts',
        'buttons-labelled',
        'real-copy',
        'landmarks',
        'heading',
      ]),
    )
    expect(q.score).toBeLessThan(60)
  })

  it('checks kept ids', () => {
    const q = scoreScreen('<nav data-dv-id="el_a"></nav>', {
      tokens,
      kind: 'element',
      keepIds: ['el_a', 'el_b'],
    })
    expect(q.failed).toEqual(['keeps-el_b'])
  })
})
