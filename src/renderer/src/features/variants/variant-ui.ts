import { create } from 'zustand'
import type { ScreenId, VariantGroupId, VariantId } from '@shared/types'

/**
 * Ephemeral variants UI state (not saved with the project): which slot each
 * group is flipped to in place, and what compare mode is showing.
 */
export interface CompareState {
  screenId: ScreenId
  /** Columns, left to right. */
  variantIds: VariantId[]
  /** Set when comparing an open group, so picking resolves that group. */
  groupId?: VariantGroupId
  title: string
  /** Index into the pickable columns (not the current version) that ← → move and Enter picks. */
  focus?: number
  /** Render every column at this device's size instead of the screen's own. */
  device?: 'desktop' | 'mobile'
}

interface VariantUIState {
  /** groupId → flip slot (0 = original, 1..N = option). Missing = default slot. */
  slots: Record<VariantGroupId, number>
  compare: CompareState | null
  setSlot(groupId: VariantGroupId, slot: number): void
  clearSlot(groupId: VariantGroupId): void
  openCompare(c: CompareState): void
  updateCompare(patch: Partial<CompareState>): void
  closeCompare(): void
}

export const useVariantUI = create<VariantUIState>()((set) => ({
  slots: {},
  compare: null,
  setSlot: (groupId, slot) => set((s) => ({ slots: { ...s.slots, [groupId]: slot } })),
  clearSlot: (groupId) =>
    set((s) => {
      const { [groupId]: _drop, ...rest } = s.slots
      void _drop
      return { slots: rest }
    }),
  openCompare: (compare) => set({ compare }),
  updateCompare: (patch) => set((s) => (s.compare ? { compare: { ...s.compare, ...patch } } : s)),
  closeCompare: () => set({ compare: null }),
}))
