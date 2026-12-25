/**
 * AI engine contract.
 *
 * Providers are dumb: they take a system prompt + user prompt and stream text
 * back. All product logic (prompt building, output parsing) lives in
 * shared/ai so it is provider-agnostic and testable with the mock provider.
 *
 * In the desktop app, providers run in the Electron main process and spawn the
 * user's own locally installed CLI (`claude -p`, `codex exec`) with the user's
 * own login. We never bundle or proxy credentials. In the web build only the
 * `anthropic` (user's API key) and `mock` providers exist.
 */
export type ProviderId = 'claude-code' | 'codex' | 'anthropic' | 'mock'

export interface ProviderStatus {
  id: ProviderId
  label: string
  available: boolean
  /** e.g. CLI version string */
  version?: string
  /** Why unavailable / what the user should do. */
  detail?: string
}

export interface AIImageInput {
  /** base64 without the data: prefix */
  data: string
  mediaType: 'image/png' | 'image/jpeg' | 'image/webp'
}

export interface AIRunRequest {
  /** Caller-chosen id; used to correlate stream events and cancel. */
  runId: string
  provider: ProviderId
  system: string
  prompt: string
  images?: AIImageInput[]
  model?: string
  /** Hint for providers that support it. */
  maxTokens?: number
}

export type AIStreamEvent =
  | { runId: string; type: 'start' }
  | { runId: string; type: 'delta'; text: string }
  | { runId: string; type: 'done'; text: string; usage?: AIUsage }
  | { runId: string; type: 'error'; message: string }
  | { runId: string; type: 'cancelled' }

export interface AIUsage {
  inputTokens?: number
  outputTokens?: number
  costUsd?: number
}

export interface AIRunResult {
  runId: string
  text: string
  usage?: AIUsage
}

/** Implemented once per provider (main process for CLIs, renderer for web). */
export interface AIProvider {
  readonly id: ProviderId
  readonly label: string
  detect(): Promise<ProviderStatus>
  run(
    req: AIRunRequest,
    onEvent: (event: AIStreamEvent) => void,
    signal: AbortSignal,
  ): Promise<AIRunResult>
}
