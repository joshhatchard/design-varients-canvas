import { describe, expect, it } from 'vitest'
import { createMockProvider } from './providers/mock'
import { generateScreenVariants, nextInterviewStep } from './engine'
import type { AIRunner } from './runner'
import { createDesignSystem } from '../design-system/defaults'
import { PROJECT_SCHEMA_VERSION, type Project } from '../types/project'
import type { Screen } from '../types/screen'

const mock = createMockProvider({ delayMs: 0 })
let n = 0
const runner: AIRunner = async (input, opts) => {
  const r = await mock.run(
    { runId: `r${n++}`, provider: 'mock', ...input },
    (e) => e.type === 'delta' && opts?.onDelta?.(e.text),
    new AbortController().signal,
  )
  return r.text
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
const project: Project = {
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id: 'prj_1',
  name: 'Test',
  onboarded: true,
  designSystem: createDesignSystem(),
  screens: [screen],
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '',
  updatedAt: '',
}

describe('engine with mock provider', () => {
  it('generates N screen variants', async () => {
    const out = await generateScreenVariants({
      runner,
      project,
      screen,
      request: 'a landing page',
      count: 3,
    })
    expect(out).toHaveLength(3)
    for (const v of out) {
      expect(v).not.toBeInstanceOf(Error)
      if (!(v instanceof Error)) expect(v.html).toContain('<main')
    }
  })

  it('runs an interview step', async () => {
    const step = await nextInterviewStep(runner, {
      kind: 'design-system',
      depth: 'quick',
      context: 'x',
      transcript: [],
    })
    expect(step.done).toBe(false)
  })
})
