import Anthropic from '@anthropic-ai/sdk'
import type { AIProvider, AIRunResult, AIUsage, ProviderStatus } from '../../types/ai'

/**
 * Anthropic Messages API with the user's own API key, via the official SDK
 * (streaming). Works in the main process and, with `browser: true`, directly
 * from the web build (the key never leaves the user's machine except to
 * api.anthropic.com).
 *
 * - The system prompt is marked for prompt caching: it only depends on the
 *   design system, so the N parallel variant runs share it.
 * - Current models think adaptively by default; `effort` maps to
 *   `output_config.effort`.
 * - On models that support it, server-side refusal fallbacks are on, so a
 *   safety decline is retried on a fallback model inside the same call.
 */

const LABEL = 'Anthropic API key'

/** Models that accept the server-side `fallbacks: "default"` parameter. */
const FALLBACK_MODELS = [
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-6',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-6',
  'claude-sonnet-5-5',
]
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

export function supportsFallbacks(model: string): boolean {
  return FALLBACK_MODELS.includes(model)
}

/** Turn an SDK error into a short message the UI can show. */
export function describeAnthropicError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError)
    return 'The Anthropic API key was rejected. Check it in Settings → AI.'
  if (e instanceof Anthropic.PermissionDeniedError)
    return 'This API key is not allowed to use that model.'
  if (e instanceof Anthropic.NotFoundError)
    return 'Model not found. Pick another model in Settings → AI.'
  if (e instanceof Anthropic.RateLimitError)
    return 'Rate limited by the Anthropic API. Try again shortly.'
  if (e instanceof Anthropic.BadRequestError)
    return `The Anthropic API refused the request: ${e.message}`
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the Anthropic API.'
  if (e instanceof Anthropic.APIError) return `Anthropic API error ${e.status ?? ''}: ${e.message}`
  return e instanceof Error ? e.message : String(e)
}

export function createAnthropicProvider(opts: {
  getApiKey: () => string | undefined
  defaultModel: () => string
  browser?: boolean
  /** For tests: inject a client. */
  createClient?: (apiKey: string) => Anthropic
}): AIProvider {
  let cached: { key: string; client: Anthropic } | null = null
  const clientFor = (key: string): Anthropic => {
    if (cached?.key === key) return cached.client
    const client =
      opts.createClient?.(key) ??
      new Anthropic({ apiKey: key, dangerouslyAllowBrowser: !!opts.browser })
    cached = { key, client }
    return client
  }

  return {
    id: 'anthropic',
    label: LABEL,
    async detect(): Promise<ProviderStatus> {
      const key = opts.getApiKey()
      return {
        id: 'anthropic',
        label: LABEL,
        available: !!key,
        detail: key ? undefined : 'Add an API key in Settings → AI.',
      }
    },
    async run(req, onEvent, signal): Promise<AIRunResult> {
      const key = opts.getApiKey()
      if (!key) {
        const message = 'No Anthropic API key set. Add one in Settings → AI.'
        onEvent({ runId: req.runId, type: 'error', message })
        throw new Error(message)
      }
      const model = req.model || opts.defaultModel()
      const content: Anthropic.Beta.BetaContentBlockParam[] = (req.images ?? []).map((img) => ({
        type: 'image',
        source: { type: 'base64', media_type: img.mediaType, data: img.data },
      }))
      content.push({ type: 'text', text: req.prompt })

      const fallbacks = supportsFallbacks(model)
      onEvent({ runId: req.runId, type: 'start' })
      let text = ''
      try {
        const stream = clientFor(key).beta.messages.stream(
          {
            model,
            max_tokens: req.maxTokens ?? 32000,
            system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
            messages: [{ role: 'user', content }],
            ...(req.effort ? { output_config: { effort: req.effort } } : {}),
            ...(fallbacks ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const } : {}),
          },
          { signal },
        )
        stream.on('text', (delta) => {
          text += delta
          onEvent({ runId: req.runId, type: 'delta', text: delta })
        })
        const message = await stream.finalMessage()
        if (message.stop_reason === 'refusal') {
          const why =
            message.stop_details && 'explanation' in message.stop_details
              ? message.stop_details.explanation
              : null
          throw new Error(`The model declined this request${why ? `: ${why}` : '.'}`)
        }
        const final = message.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('')
        const usage: AIUsage = {
          inputTokens:
            message.usage.input_tokens +
            (message.usage.cache_read_input_tokens ?? 0) +
            (message.usage.cache_creation_input_tokens ?? 0),
          outputTokens: message.usage.output_tokens,
        }
        const out = final || text
        onEvent({ runId: req.runId, type: 'done', text: out, usage })
        return { runId: req.runId, text: out, usage }
      } catch (e) {
        if (
          signal.aborted ||
          (e instanceof Error && e.name === 'AbortError') ||
          e instanceof Anthropic.APIUserAbortError
        ) {
          onEvent({ runId: req.runId, type: 'cancelled' })
          throw new DOMException('Cancelled', 'AbortError')
        }
        const message = describeAnthropicError(e)
        onEvent({ runId: req.runId, type: 'error', message })
        throw new Error(message, { cause: e })
      }
    },
  }
}
