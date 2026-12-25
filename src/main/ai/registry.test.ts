// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { AIProvider, AIStreamEvent, ProviderId } from '@shared/types/ai'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/types/settings'
import { AIRegistry } from './registry'

function provider(id: ProviderId, error?: string): AIProvider & { models: (string | undefined)[] } {
  const models: (string | undefined)[] = []
  return {
    id,
    label: id,
    models,
    async detect() {
      return { id, label: id, available: true }
    },
    async run(req, onEvent) {
      models.push(req.model)
      if (error) throw new Error(error)
      onEvent({ runId: req.runId, type: 'delta', text: id })
      return { runId: req.runId, text: id }
    },
  }
}

function settings(patch: Partial<AppSettings>): AppSettings {
  const s = structuredClone(DEFAULT_SETTINGS)
  s.providers['claude-code'].model = 'opus'
  s.providers.codex.model = 'gpt-5'
  return { ...s, ...patch }
}

describe('AIRegistry fallback', () => {
  it('uses the fallback engine from settings with that engine’s model', async () => {
    const claude = provider('claude-code', 'Not logged in · Please run /login')
    const codex = provider('codex')
    const reg = new AIRegistry(() => settings({ fallbackProvider: 'codex' }), {
      'claude-code': claude,
      codex,
    })
    const events: AIStreamEvent[] = []
    const res = await reg.run(
      { runId: 'r', provider: 'claude-code', system: 's', prompt: 'p', model: 'sonnet' },
      (e) => events.push(e),
    )
    expect(res).toMatchObject({ text: 'codex', provider: 'codex' })
    expect(claude.models).toEqual(['sonnet'])
    expect(codex.models).toEqual(['gpt-5'])
    expect(events.some((e) => e.type === 'fallback')).toBe(true)
  })

  it('has no fallback unless one is set, and a request can turn it off', async () => {
    const codex = provider('codex')
    const reg = new AIRegistry(() => settings({}), {
      'claude-code': provider('claude-code', 'spawn claude ENOENT'),
      codex,
    })
    await expect(
      reg.run({ runId: 'a', provider: 'claude-code', system: 's', prompt: 'p' }, () => {}),
    ).rejects.toThrow(/isn't installed/)
    const withFallback = new AIRegistry(() => settings({ fallbackProvider: 'codex' }), {
      'claude-code': provider('claude-code', 'spawn claude ENOENT'),
      codex,
    })
    await expect(
      withFallback.run(
        { runId: 'b', provider: 'claude-code', system: 's', prompt: 'p', fallbackProviders: [] },
        () => {},
      ),
    ).rejects.toThrow(/isn't installed/)
    expect(codex.models).toEqual([])
  })

  it('tests a connection', async () => {
    const reg = new AIRegistry(() => settings({}))
    expect(await reg.test('mock')).toMatchObject({ id: 'mock', ok: true })
  })
})

describe('AIRegistry usage', () => {
  it('logs each run with the engine that answered', async () => {
    const { UsageLog } = await import('@shared/ai/usage')
    const log = new UsageLog()
    const reg = new AIRegistry(
      () => settings({ fallbackProvider: 'codex' }),
      { 'claude-code': provider('claude-code', 'Not logged in'), codex: provider('codex') },
      log,
    )
    await reg.run(
      { runId: 'u1', provider: 'claude-code', system: 's', prompt: 'p', purpose: 'screen' },
      () => {},
    )
    const s = await reg.usage()
    expect(s.total.runs).toBe(1)
    expect(s.recent[0]).toMatchObject({
      provider: 'codex',
      requestedProvider: 'claude-code',
      purpose: 'screen',
      ok: true,
    })
    await reg.clearUsage()
    expect((await reg.usage()).total.runs).toBe(0)
  })
})
