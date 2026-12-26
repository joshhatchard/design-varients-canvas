import { describe, expect, it } from 'vitest'
import { proposeDesignSystems } from './engine'
import { createMockProvider } from './providers/mock'
import type { AIRunInput, AIRunner } from './runner'

const mock = createMockProvider({ delayMs: 0 })
let n = 0
const prompts: AIRunInput[] = []
const runner: AIRunner = async (input, opts) => {
  prompts.push(input)
  const r = await mock.run(
    { runId: `p${n++}`, provider: 'mock', ...input },
    () => {},
    opts?.signal ?? new AbortController().signal,
  )
  return r.text
}

describe('proposeDesignSystems', () => {
  it('returns three visibly different, sanitised systems (mock provider)', async () => {
    const out = await proposeDesignSystems({ runner, request: 'calm fintech' })
    expect(out).toHaveLength(3)
    expect(new Set(out.map((o) => o.label)).size).toBe(3)
    expect(new Set(out.map((o) => o.tokens.colors.background)).size).toBeGreaterThan(1)
    expect(new Set(out.map((o) => o.tokens.radius.md)).size).toBeGreaterThan(1)
    for (const o of out) {
      expect(o.tokens.components).toBeDefined()
      expect(o.rationale).toBeTruthy()
    }
    expect(prompts.some((p) => p.prompt.includes('calm fintech'))).toBe(true)
  })

  it('drops failed runs and rejects only when every run failed', async () => {
    let calls = 0
    const flaky: AIRunner = async (input, opts) => {
      if (input.purpose === 'design-system' && calls++ === 0) throw new Error('boom')
      return runner(input, opts)
    }
    expect(await proposeDesignSystems({ runner: flaky, request: '' })).toHaveLength(2)

    const broken: AIRunner = async (input, opts) => {
      if (input.purpose === 'design-system') throw new Error('engine offline')
      return runner(input, opts)
    }
    await expect(proposeDesignSystems({ runner: broken, request: '' })).rejects.toThrow(
      'engine offline',
    )
  })
})
