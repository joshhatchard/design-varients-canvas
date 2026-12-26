import { create } from 'zustand'
import type { PlanLimit, ProviderId } from '@shared/types'

interface PlanLimitsState {
  /** The latest limits each engine's CLI reported, with when. */
  byProvider: Partial<Record<ProviderId, { limits: PlanLimit[]; at: number }>>
  set(provider: ProviderId, limits: PlanLimit[]): void
}

/**
 * How much of their Claude or Codex plan the user has left, as the local CLI
 * reports it while running (no extra calls, nothing read from their login).
 * In memory only, so it fills in after the first generation of a session.
 */
export const usePlanLimits = create<PlanLimitsState>()((set) => ({
  byProvider: {},
  set: (provider, limits) =>
    set((s) => ({ byProvider: { ...s.byProvider, [provider]: { limits, at: Date.now() } } })),
}))
