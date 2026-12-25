import type { AIImageInput } from '../types/ai'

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
}

export interface AIRunOptions {
  onDelta?: (textSoFar: string) => void
  signal?: AbortSignal
}

export type AIRunner = (input: AIRunInput, options?: AIRunOptions) => Promise<string>
