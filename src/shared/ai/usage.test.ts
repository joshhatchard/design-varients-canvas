import { describe, expect, it } from 'vitest'
import { summarizeUsage, trackRun, UsageLog, usageRecord } from './usage'

const req = {
  runId: 'r1',
  provider: 'claude-code' as const,
  system: 's',
  prompt: 'p',
  purpose: 'screen' as const,
  model: 'opus',
}

describe('usage', () => {
  it('records a successful run with tokens, cost and time', () => {
    const rec = usageRecord(
      req,
      Date.parse('2026-12-25T10:00:00Z'),
      {
        result: {
          runId: 'r1',
          text: 'x',
          usage: { inputTokens: 100, outputTokens: 50, costUsd: 0.01 },
        },
      },
      Date.parse('2026-12-25T10:00:12Z'),
    )
    expect(rec).toEqual({
      at: '2026-12-25T10:00:00.000Z',
      runId: 'r1',
      purpose: 'screen',
      provider: 'claude-code',
      model: 'opus',
      ok: true,
      durationMs: 12000,
      inputTokens: 100,
      outputTokens: 50,
      costUsd: 0.01,
    })
  })

  it('records which engine answered after a fallback', () => {
    const rec = usageRecord(req, 0, { result: { runId: 'r1', text: 'x', provider: 'codex' } }, 5)
    expect(rec).toMatchObject({ provider: 'codex', requestedProvider: 'claude-code' })
    expect(rec).not.toHaveProperty('model')
  })

  it('records failures with their kind and skips cancels and tests', async () => {
    const saved: number[] = []
    const log = new UsageLog([], { persist: (r) => saved.push(r.length) })
    await expect(
      trackRun(log, req, async () => {
        throw new Error('Claude AI usage limit reached')
      }),
    ).rejects.toThrow()
    await expect(
      trackRun(log, { ...req, runId: 'r2' }, async () => {
        throw new DOMException('Cancelled', 'AbortError')
      }),
    ).rejects.toThrow()
    await trackRun(log, { ...req, runId: 'r3', purpose: 'test' }, async () => ({
      runId: 'r3',
      text: 'OK',
    }))
    expect(log.all().map((r) => [r.runId, r.ok, r.errorKind])).toEqual([
      ['r1', false, 'usage-limit'],
    ])
    expect(saved).toEqual([1])
  })

  it('summarises by engine, purpose and window', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    const s = summarizeUsage(
      [
        {
          at: '2026-12-25T11:00:00Z',
          runId: 'a',
          purpose: 'screen',
          provider: 'claude-code',
          ok: true,
          durationMs: 1000,
          outputTokens: 10,
        },
        {
          at: '2026-12-22T11:00:00Z',
          runId: 'b',
          purpose: 'plan',
          provider: 'codex',
          ok: false,
          durationMs: 500,
        },
        {
          at: '2026-11-01T11:00:00Z',
          runId: 'c',
          purpose: 'screen',
          provider: 'anthropic',
          ok: true,
          durationMs: 200,
          costUsd: 0.5,
        },
      ],
      now,
    )
    expect(s.total).toMatchObject({
      runs: 3,
      failed: 1,
      durationMs: 1700,
      outputTokens: 10,
      costUsd: 0.5,
    })
    expect(s.last24h.runs).toBe(1)
    expect(s.last7d.runs).toBe(2)
    expect(s.byProvider.codex?.failed).toBe(1)
    expect(s.byPurpose.screen?.runs).toBe(2)
    expect(s.recent.map((r) => r.runId)).toEqual(['a', 'b', 'c'])
    expect(s.since).toBe('2026-11-01T11:00:00Z')
  })

  it('caps the log', () => {
    const log = new UsageLog([], { max: 2 })
    for (const id of ['a', 'b', 'c'])
      log.add(usageRecord({ ...req, runId: id }, 0, { result: { runId: id, text: '' } }, 1))
    expect(log.all().map((r) => r.runId)).toEqual(['b', 'c'])
  })
})
