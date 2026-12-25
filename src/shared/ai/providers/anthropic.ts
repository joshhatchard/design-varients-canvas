import type { AIProvider, AIRunResult, ProviderStatus } from '../../types/ai'

/**
 * Anthropic Messages API with the user's own API key (streaming SSE via fetch).
 * Works in the main process and, with `browser: true`, directly from the web build.
 */
export function createAnthropicProvider(opts: {
  getApiKey: () => string | undefined
  defaultModel: () => string
  browser?: boolean
}): AIProvider {
  return {
    id: 'anthropic',
    label: 'Anthropic API key',
    async detect(): Promise<ProviderStatus> {
      const key = opts.getApiKey()
      return {
        id: 'anthropic',
        label: 'Anthropic API key',
        available: !!key,
        detail: key ? undefined : 'Add an API key in Settings → AI.',
      }
    },
    async run(req, onEvent, signal): Promise<AIRunResult> {
      const key = opts.getApiKey()
      if (!key) throw new Error('No Anthropic API key set')
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      }
      if (opts.browser) headers['anthropic-dangerous-direct-browser-access'] = 'true'
      const content: unknown[] = (req.images ?? []).map((img) => ({
        type: 'image',
        source: { type: 'base64', media_type: img.mediaType, data: img.data },
      }))
      content.push({ type: 'text', text: req.prompt })
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify({
          model: req.model ?? opts.defaultModel(),
          max_tokens: req.maxTokens ?? 16000,
          system: req.system,
          stream: true,
          messages: [{ role: 'user', content }],
        }),
      })
      if (!res.ok || !res.body) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`)
      onEvent({ runId: req.runId, type: 'start' })
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      let text = ''
      let inputTokens: number | undefined
      let outputTokens: number | undefined
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        let nl: number
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim()
          buf = buf.slice(nl + 1)
          if (!line.startsWith('data:')) continue
          const evt = JSON.parse(line.slice(5))
          if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
            text += evt.delta.text
            onEvent({ runId: req.runId, type: 'delta', text: evt.delta.text })
          } else if (evt.type === 'message_start') {
            inputTokens = evt.message?.usage?.input_tokens
          } else if (evt.type === 'message_delta') {
            outputTokens = evt.usage?.output_tokens
          } else if (evt.type === 'error') {
            throw new Error(evt.error?.message ?? 'Anthropic stream error')
          }
        }
      }
      const usage = { inputTokens, outputTokens }
      onEvent({ runId: req.runId, type: 'done', text, usage })
      return { runId: req.runId, text, usage }
    },
  }
}
