import type { AIEffort, AIImageInput, AIPurpose } from '../types/ai'

/**
 * What the engine needs from the platform: run one prompt, stream text, return
 * the full text. The renderer builds this on top of the bridge (provider,
 * model, concurrency and cancellation come from settings there).
 */
export interface AIRunInput {
  system: string
  prompt: string
  images?: AIImageInput[]
  maxTokens?: number
  /** Reasoning effort hint; omitted means the provider default. */
  effort?: AIEffort
  /** What the run is for (usage tracking). */
  purpose?: AIPurpose
}

export interface AIRunOptions {
  onDelta?: (textSoFar: string) => void
  signal?: AbortSignal
}

export type AIRunner = (input: AIRunInput, options?: AIRunOptions) => Promise<string>
