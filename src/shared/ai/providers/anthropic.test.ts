import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import type { AIStreamEvent } from '../../types/ai'
import { createAnthropicProvider, supportsFallbacks } from './anthropic'

/** A stand-in for the SDK client: records the request and plays back a stream. */
function fakeClient(opts: {
  deltas?: string[]
  message?: Partial<Anthropic.Beta.BetaMessage>
  error?: unknown
}) {
  const requests: unknown[] = []
  const client = {
    beta: {
      messages: {
        stream(params: unknown) {
          requests.push(params)
          const listeners: ((t: string) => void)[] = []
          return {
            on(event: string, cb: (t: string) => void) {
              if (event === 'text') listeners.push(cb)
              return this
            },
            async finalMessage() {
              if (opts.error) throw opts.error
              for (const d of opts.deltas ?? []) listeners.forEach((l) => l(d))
              return {
                content: [{ type: 'text', text: (opts.deltas ?? []).join('') }],
                stop_reason: 'end_turn',
                stop_details: null,
                usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 90 },
                ...opts.message,
              }
            },
          }
        },
      },
    },
  } as unknown as Anthropic
  return { client, requests }
}

function provider(client: Anthropic, model = 'claude-sonnet-5-6') {
  return createAnthropicProvider({
    getApiKey: () => 'sk-test',
    defaultModel: () => model,
    createClient: () => client,
  })
}

describe('Anthropic provider', () => {
  it('streams text, caches the system prompt and maps effort', async () => {
    const { client, requests } = fakeClient({ deltas: ['<screen>', '</screen>'] })
    const events: AIStreamEvent[] = []
    const r = await provider(client).run(
      {
        runId: 'a',
        provider: 'anthropic',
        system: 'SYS',
        prompt: 'P',
        effort: 'low',
        images: [{ data: 'aGk=', mediaType: 'image/png' }],
      },
      (e) => events.push(e),
      new AbortController().signal,
    )
    expect(r.text).toBe('<screen></screen>')
    expect(r.usage).toEqual({ inputTokens: 100, outputTokens: 5 })
    expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'delta', 'done'])
    expect(requests[0]).toMatchObject({
      model: 'claude-sonnet-5-6',
      system: [{ type: 'text', text: 'SYS', cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aGk=' } },
            { type: 'text', text: 'P' },
          ],
        },
      ],
    })
  })

  it('leaves out fallbacks for models without them', async () => {
    const { client, requests } = fakeClient({ deltas: ['x'] })
    await provider(client, 'claude-haiku-5-5').run(
      { runId: 'b', provider: 'anthropic', system: 's', prompt: 'p' },
      () => {},
      new AbortController().signal,
    )
    expect(requests[0]).not.toHaveProperty('fallbacks')
    expect(requests[0]).not.toHaveProperty('output_config')
    expect(supportsFallbacks('claude-opus-5-6')).toBe(true)
  })

  it('turns a refusal into an error', async () => {
    const { client } = fakeClient({
      message: {
        stop_reason: 'refusal',
        stop_details: { type: 'refusal', category: null, explanation: 'Not allowed' },
      } as Partial<Anthropic.Beta.BetaMessage>,
    })
    const events: AIStreamEvent[] = []
    await expect(
      provider(client).run(
        { runId: 'c', provider: 'anthropic', system: 's', prompt: 'p' },
        (e) => events.push(e),
        new AbortController().signal,
      ),
    ).rejects.toThrow('The model declined this request: Not allowed')
    expect(events.at(-1)?.type).toBe('error')
  })

  it('explains a rejected key', async () => {
    const err = new Anthropic.AuthenticationError(
      401,
      { type: 'error' },
      'invalid x-api-key',
      new Headers(),
    )
    const { client } = fakeClient({ error: err })
    await expect(
      provider(client).run(
        { runId: 'd', provider: 'anthropic', system: 's', prompt: 'p' },
        () => {},
        new AbortController().signal,
      ),
    ).rejects.toThrow(/API key was rejected/)
  })

  it('reports a missing key in detect and run', async () => {
    const p = createAnthropicProvider({ getApiKey: () => undefined, defaultModel: () => 'm' })
    expect(await p.detect()).toMatchObject({ available: false })
    await expect(
      p.run(
        { runId: 'e', provider: 'anthropic', system: 's', prompt: 'p' },
        () => {},
        new AbortController().signal,
      ),
    ).rejects.toThrow(/No Anthropic API key/)
  })
})
