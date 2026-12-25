import type {
  AIProvider,
  AIRunRequest,
  AIRunResult,
  AIStreamEvent,
  ProviderId,
  ProviderStatus,
  ProviderTestResult,
} from '@shared/types/ai'
import type { AppSettings } from '@shared/types/settings'
import { fallbackChain, runWithFallback, testProvider } from '@shared/ai/fallback'
import { createAnthropicProvider } from '@shared/ai/providers/anthropic'
import { createMockProvider } from '@shared/ai/providers/mock'
import { createClaudeCodeProvider } from './providers/claude-code'
import { createCodexProvider } from './providers/codex'
import { trackRun, UsageLog, type UsageSummary } from '@shared/ai/usage'
import { defaultUsageFile, openUsageLog } from './usage-store'

/**
 * Owns provider instances and in-flight runs in the main process. A run goes
 * to the requested provider and, if that fails before writing anything, to
 * the fallback engine from settings (see shared/ai/fallback.ts).
 */
export class AIRegistry {
  private providers: Record<ProviderId, AIProvider>
  private runs = new Map<string, AbortController>()
  /** Per-generation usage, persisted to userData/ai-usage.json in the app. */
  private usageLog: Promise<UsageLog>

  constructor(
    private getSettings: () => AppSettings,
    /** For tests: replace providers. */
    overrides: Partial<Record<ProviderId, AIProvider>> = {},
    /** For tests: a usage log to use instead of the file. */
    usage?: UsageLog,
  ) {
    this.usageLog = usage
      ? Promise.resolve(usage)
      : defaultUsageFile().then((f) => (f ? openUsageLog(f) : new UsageLog()))
    const s = () => this.getSettings().providers
    this.providers = {
      'claude-code': createClaudeCodeProvider({
        binary: () => s()['claude-code'].binaryPath || 'claude',
        model: () => s()['claude-code'].model,
        extraArgs: () => s()['claude-code'].extraArgs ?? [],
      }),
      codex: createCodexProvider({
        binary: () => s().codex.binaryPath || 'codex',
        model: () => s().codex.model,
        extraArgs: () => s().codex.extraArgs ?? [],
      }),
      anthropic: createAnthropicProvider({
        getApiKey: () => s().anthropic.apiKey,
        defaultModel: () => s().anthropic.model,
      }),
      mock: createMockProvider(),
      ...overrides,
    }
  }

  /** The model configured for a provider in settings, if any. */
  private modelFor(id: ProviderId): string | undefined {
    const p = this.getSettings().providers
    if (id === 'claude-code' || id === 'codex') return p[id].model || undefined
    if (id === 'anthropic') return p.anthropic.model || undefined
    return undefined
  }

  detectAll(): Promise<ProviderStatus[]> {
    return Promise.all(Object.values(this.providers).map((p) => p.detect()))
  }

  detect(id: ProviderId): Promise<ProviderStatus> {
    return this.providers[id].detect()
  }

  /** Short connection test for Settings → AI. */
  test(id: ProviderId): Promise<ProviderTestResult> {
    const provider = this.providers[id]
    if (!provider) throw new Error(`Unknown provider ${id}`)
    return testProvider(provider, { model: this.modelFor(id) })
  }

  async run(req: AIRunRequest, emit: (e: AIStreamEvent) => void): Promise<AIRunResult> {
    if (!this.providers[req.provider]) throw new Error(`Unknown provider ${req.provider}`)
    const ids = fallbackChain(
      req.provider,
      req.fallbackProviders ?? [this.getSettings().fallbackProvider],
    )
    const chain = ids.map((id, i) => ({
      provider: this.providers[id],
      model: i === 0 ? (req.model ?? this.modelFor(id)) : this.modelFor(id),
    }))
    const ac = new AbortController()
    this.runs.set(req.runId, ac)
    const log = await this.usageLog
    try {
      return await trackRun(log, req, () =>
        runWithFallback({ req, chain, emit, signal: ac.signal }),
      )
    } finally {
      this.runs.delete(req.runId)
    }
  }

  async usage(): Promise<UsageSummary> {
    return (await this.usageLog).summary()
  }

  async clearUsage(): Promise<void> {
    ;(await this.usageLog).clear()
  }

  cancel(runId: string): void {
    this.runs.get(runId)?.abort()
  }

  cancelAll(): void {
    this.runs.forEach((ac) => ac.abort())
  }
}
