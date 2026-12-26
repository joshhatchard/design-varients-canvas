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
  /** CLI found on this machine (CLIs only). */
  installed?: boolean
  /**
   * Whether the CLI reports a signed-in user (`claude auth status`,
   * `codex login status`). Undefined when the CLI can't tell us. We only ask
   * the CLI; we never read its credential files.
   */
  signedIn?: boolean
}

/** What a run is for; used for usage tracking and per-task tuning. */
export type AIPurpose =
  | 'plan'
  | 'screen'
  | 'screenshot'
  | 'edit'
  | 'element'
  | 'element-edit'
  | 'microflow'
  | 'design-system'
  | 'repair'
  | 'interview'
  | 'intent'
  | 'chat'
  | 'test'
  | 'other'

/** How hard the model should think. Providers map it to their own knob. */
export type AIEffort = 'low' | 'medium' | 'high'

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
  /** Reasoning effort hint (planner and routing use 'low'). */
  effort?: AIEffort
  /** What the run is for (usage tracking). */
  purpose?: AIPurpose
  /**
   * Providers to try, in order, if `provider` fails before writing anything
   * (missing CLI, signed out, usage limit, outage). Omit to use the fallback
   * from settings; pass [] for none.
   */
  fallbackProviders?: ProviderId[]
}

export type AIStreamEvent =
  | { runId: string; type: 'start' }
  | { runId: string; type: 'delta'; text: string }
  | { runId: string; type: 'done'; text: string; usage?: AIUsage; limits?: PlanLimit[] }
  | { runId: string; type: 'error'; message: string }
  | { runId: string; type: 'cancelled' }
  /**
   * The run's provider failed before writing anything and the run moved to
   * the next provider in the fallback chain. Informational; more deltas follow.
   */
  | { runId: string; type: 'fallback'; from: ProviderId; to: ProviderId; reason: string }

/**
 * One of the user's plan limits as their CLI reported it during a run (for
 * example Claude Code's 5-hour and weekly windows, or Codex's primary and
 * secondary windows). Fields the CLI didn't send are left out.
 */
export interface PlanLimit {
  /** "Session (5h)", "Weekly", ... */
  label: string
  /** 0 to 100 when the CLI reports it. */
  usedPercent?: number
  /** ISO time the window resets. */
  resetsAt?: string
  /** The CLI's own word for it: "allowed", "allowed_warning", "rejected". */
  status?: string
}

export interface AIUsage {
  inputTokens?: number
  outputTokens?: number
  costUsd?: number
}

export interface AIRunResult {
  runId: string
  text: string
  usage?: AIUsage
  /** Provider that produced the text (differs from the request after a fallback). */
  provider?: ProviderId
  /** Set when a fallback happened: the provider that failed first, and why. */
  fallbackFrom?: { provider: ProviderId; reason: string }
}

/** Result of a short "test connection" run for the settings screen. */
export interface ProviderTestResult {
  id: ProviderId
  ok: boolean
  /** One sentence for the UI: what works, or what to do. */
  message: string
  /** What kind of failure, for icons or a "how to fix" link. */
  errorKind?: AIErrorKind
  latencyMs?: number
  version?: string
}

/** Failure categories shared by all providers (see shared/ai/errors.ts). */
export type AIErrorKind =
  | 'not-installed'
  | 'signed-out'
  | 'auth'
  | 'usage-limit'
  | 'rate-limit'
  | 'overloaded'
  | 'network'
  | 'model'
  | 'refused'
  | 'timeout'
  | 'cancelled'
  | 'other'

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
