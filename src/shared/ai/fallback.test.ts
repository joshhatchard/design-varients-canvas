import { describe, expect, it } from 'vitest'
import type { AIProvider, AIStreamEvent, ProviderId, ProviderStatus } from '../types/ai'
import { classifyAIError, describeAIError } from './errors'
import { fallbackChain, runWithFallback, testProvider } from './fallback'
import { createMockProvider } from './providers/mock'

/** A provider that fails with `error` (optionally after writing some text), or answers `text`. */
function fakeProvider(
  id: ProviderId,
  behaviour: { error?: string; after?: string; text?: string; status?: Partial<ProviderStatus> },
): AIProvider & { calls: { model?: string }[] } {
  const calls: { model?: string }[] = []
  return {
    id,
    label: id,
    calls,
    async detect() {
      return { id, label: id, available: true, ...behaviour.status }
    },
    async run(req, onEvent, signal) {
      calls.push({ model: req.model })
      onEvent({ runId: req.runId, type: 'start' })
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
      if (behaviour.after) onEvent({ runId: req.runId, type: 'delta', text: behaviour.after })
      if (behaviour.error) {
        onEvent({ runId: req.runId, type: 'error', message: behaviour.error })
        throw new Error(behaviour.error)
      }
      const text = behaviour.text ?? 'OK'
      onEvent({ runId: req.runId, type: 'delta', text })
      onEvent({ runId: req.runId, type: 'done', text })
      return { runId: req.runId, text }
    },
  }
}

const req = { runId: 'r', provider: 'claude-code' as const, system: 's', prompt: 'p' }

describe('classifyAIError', () => {
  it.each([
    ['Not logged in · Please run /login', 'signed-out'],
    ['Error: Not logged in. Run `codex login` or set CODEX_API_KEY.', 'signed-out'],
    ['Invalid API key · Please run /login', 'signed-out'],
    ['spawn claude ENOENT', 'not-installed'],
    ["'codex' is not recognized as an internal or external command", 'not-installed'],
    ['Claude AI usage limit reached|1767000000', 'usage-limit'],
    ["You've hit your usage limit. Upgrade or try again later.", 'usage-limit'],
    ['Your credit balance is too low to access the Anthropic API', 'usage-limit'],
    ['rate_limit (HTTP 429)', 'rate-limit'],
    ['overloaded (HTTP 529)', 'overloaded'],
    ['getaddrinfo ENOTFOUND api.anthropic.com', 'network'],
    ['The Anthropic API key was rejected. Check it in Settings → AI.', 'auth'],
    ['Model not found. Pick another model', 'model'],
    ['The model declined this request.', 'refused'],
    ['something odd', 'other'],
  ])('%s → %s', (message, kind) => {
    expect(classifyAIError(new Error(message))).toBe(kind)
  })

  it('recognises aborts', () => {
    expect(classifyAIError(new DOMException('Cancelled', 'AbortError'))).toBe('cancelled')
  })
})

describe('describeAIError', () => {
  it('gives a plain sentence with the details underneath', () => {
    expect(describeAIError('Error: Not logged in. Run `codex login`.', 'codex')).toBe(
      "Codex isn't signed in. Open a terminal, run `codex login`, then try again.\n\nDetails: Error: Not logged in. Run `codex login`.",
    )
  })

  it('is stable when applied twice and keeps unknown errors as they are', () => {
    const once = describeAIError('spawn claude ENOENT', 'claude-code')
    expect(once).toMatch(/^Claude Code isn't installed/)
    expect(describeAIError(once, 'claude-code')).toBe(once)
    expect(describeAIError('weird failure', 'codex')).toBe('weird failure')
  })

  it('shows the message inside a JSON body, never the JSON', () => {
    const body = JSON.stringify({
      type: 'error',
      error: { type: 'invalid_request_error', message: 'Prompt is "too" long' },
      request_id: 'req_1',
    })
    expect(describeAIError(`API Error: 400 ${body}`, 'claude-code')).toBe(
      'API Error: 400: Prompt is "too" long',
    )
    const nested = JSON.stringify({ message: JSON.stringify({ detail: 'Bad input' }) })
    expect(describeAIError(nested, 'codex')).toBe('Bad input')
    expect(describeAIError('{"type":"error"}', 'codex')).toBe('Something went wrong with the AI.')
    // The kind of failure is still read from the JSON.
    const busy = describeAIError('529 {"error":{"type":"overloaded_error"}}', 'claude-code')
    expect(busy).toMatch(/busy or down/)
    expect(busy).not.toContain('{')
  })
})

describe('runWithFallback', () => {
  it('moves to the fallback engine when the first fails before writing', async () => {
    const a = fakeProvider('claude-code', { error: 'Claude AI usage limit reached|1767000000' })
    const b = fakeProvider('codex', { text: 'from codex' })
    const events: AIStreamEvent[] = []
    const res = await runWithFallback({
      req,
      chain: [
        { provider: a, model: 'opus' },
        { provider: b, model: 'gpt' },
      ],
      emit: (e) => events.push(e),
      signal: new AbortController().signal,
    })
    expect(res).toMatchObject({ text: 'from codex', provider: 'codex' })
    expect(res.fallbackFrom?.provider).toBe('claude-code')
    expect(res.fallbackFrom?.reason).toMatch(/^Claude Code has reached its usage limit/)
    expect(a.calls).toEqual([{ model: 'opus' }])
    expect(b.calls).toEqual([{ model: 'gpt' }])
    // One start, no error from the failed engine, a fallback notice, then codex's output.
    expect(events.map((e) => e.type)).toEqual(['start', 'fallback', 'delta', 'done'])
    expect(events[1]).toMatchObject({ from: 'claude-code', to: 'codex' })
  })

  it('does not fall back after text has streamed', async () => {
    const a = fakeProvider('claude-code', { after: '<screen>', error: 'overloaded (HTTP 529)' })
    const b = fakeProvider('codex', {})
    const events: AIStreamEvent[] = []
    await expect(
      runWithFallback({
        req,
        chain: [{ provider: a }, { provider: b }],
        emit: (e) => events.push(e),
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/busy or down/)
    expect(b.calls).toHaveLength(0)
    expect(events.at(-1)).toMatchObject({ type: 'error' })
  })

  it('reports the last engine’s error, in plain words, when all fail', async () => {
    const events: AIStreamEvent[] = []
    await expect(
      runWithFallback({
        req,
        chain: [
          { provider: fakeProvider('claude-code', { error: 'spawn claude ENOENT' }) },
          { provider: fakeProvider('codex', { error: 'Not logged in' }) },
        ],
        emit: (e) => events.push(e),
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/^Codex isn't signed in/)
    expect(events.filter((e) => e.type === 'error')).toHaveLength(1)
  })

  it('never falls back on cancel', async () => {
    const ac = new AbortController()
    ac.abort()
    const b = fakeProvider('codex', {})
    await expect(
      runWithFallback({
        req,
        chain: [{ provider: fakeProvider('claude-code', {}) }, { provider: b }],
        emit: () => {},
        signal: ac.signal,
      }),
    ).rejects.toThrow('Cancelled')
    expect(b.calls).toHaveLength(0)
  })

  it('builds a chain without duplicates', () => {
    expect(fallbackChain('codex', ['codex', undefined, 'anthropic'])).toEqual([
      'codex',
      'anthropic',
    ])
  })
})

describe('testProvider', () => {
  it('passes with a working engine and reports the time', async () => {
    const r = await testProvider(createMockProvider({ delayMs: 0 }))
    expect(r).toMatchObject({ id: 'mock', ok: true })
    expect(r.message).toMatch(/is working \(answered in \d+\.\ds\)/)
  })

  it('stops early when the CLI is missing or signed out, without a run', async () => {
    const missing = fakeProvider('codex', {
      status: { available: false, installed: false, detail: 'Codex CLI not found.' },
    })
    expect(await testProvider(missing)).toMatchObject({
      ok: false,
      errorKind: 'not-installed',
      message: 'Codex CLI not found.',
    })
    expect(missing.calls).toHaveLength(0)
    const out = fakeProvider('claude-code', {
      status: { available: false, installed: true, signedIn: false },
    })
    expect(await testProvider(out)).toMatchObject({ ok: false, errorKind: 'signed-out' })
  })

  it('explains a failing run', async () => {
    const r = await testProvider(
      fakeProvider('claude-code', { error: '5-hour limit reached ∙ resets 3pm' }),
    )
    expect(r).toMatchObject({ ok: false, errorKind: 'usage-limit' })
    expect(r.message).toMatch(/^Claude Code has reached its usage limit/)
  })

  it('times out', async () => {
    const hang: AIProvider = {
      ...fakeProvider('codex', {}),
      run: (_req, _on, signal) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    }
    const r = await testProvider(hang, { timeoutMs: 20 })
    expect(r).toMatchObject({ ok: false, errorKind: 'timeout' })
    expect(r.message).toMatch(/took too long/)
  })
})
