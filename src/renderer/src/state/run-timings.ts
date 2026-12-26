import { create } from 'zustand'
import type { AIPurpose } from '@shared/types'

/** One AI run, timed in the renderer (spawn and model time included). */
export interface RunTiming {
  at: number
  purpose?: AIPurpose
  provider: string
  /** Waiting for a free slot (Settings → Parallel runs). */
  queuedMs: number
  /** From the run starting to the first streamed text; null if nothing streamed. */
  firstTextMs: number | null
  /** From the run starting to its end. */
  totalMs: number
  promptChars: number
  outputChars: number
  ok: boolean
}

const KEEP = 30

interface RunTimingsState {
  runs: RunTiming[]
  add(r: RunTiming): void
  clear(): void
}

/**
 * The last few AI runs with where their time went, for Settings → Generation
 * ("Recent runs"). Kept in memory only; nothing is sent anywhere.
 */
export const useRunTimings = create<RunTimingsState>()((set) => ({
  runs: [],
  add: (r) => set((s) => ({ runs: [r, ...s.runs].slice(0, KEEP) })),
  clear: () => set({ runs: [] }),
}))
