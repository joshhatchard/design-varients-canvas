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

/** The mix dialog: build a page from sections of these versions. */
export interface MixState {
  screenId: ScreenId
  /** Versions to take sections from, in the order shown (A, B, C…). */
  variantIds: VariantId[]
  /** Set when mixing an open group's options, so the group closes after. */
  groupId?: VariantGroupId
}

/** The remix dialog: say what to keep from each option of this group. */
export interface RemixState {
  screenId: ScreenId
  groupId: VariantGroupId
}

interface VariantUIState {
  /** groupId → flip slot (0 = original, 1..N = option). Missing = default slot. */
  slots: Record<VariantGroupId, number>
  /** groupId → options ticked in the panel, to save several as frames. */
  chosen: Record<VariantGroupId, VariantId[]>
  compare: CompareState | null
  mix: MixState | null
  remix: RemixState | null
  setSlot(groupId: VariantGroupId, slot: number): void
  /** Forget the group's flip slot and ticked options. */
  clearSlot(groupId: VariantGroupId): void
  toggleChosen(groupId: VariantGroupId, variantId: VariantId): void
  openCompare(c: CompareState): void
  updateCompare(patch: Partial<CompareState>): void
  closeCompare(): void
  openMix(m: MixState): void
  closeMix(): void
  openRemix(r: RemixState): void
  closeRemix(): void
}

export const useVariantUI = create<VariantUIState>()((set) => ({
  slots: {},
  chosen: {},
  compare: null,
  mix: null,
  remix: null,
  setSlot: (groupId, slot) => set((s) => ({ slots: { ...s.slots, [groupId]: slot } })),
  clearSlot: (groupId) =>
    set((s) => {
      const { [groupId]: _drop, ...rest } = s.slots
      const { [groupId]: _ticks, ...chosen } = s.chosen
      void _drop
      void _ticks
      return { slots: rest, chosen }
    }),
  toggleChosen: (groupId, variantId) =>
    set((s) => {
      const ids = s.chosen[groupId] ?? []
      const next = ids.includes(variantId)
        ? ids.filter((id) => id !== variantId)
        : [...ids, variantId]
      return { chosen: { ...s.chosen, [groupId]: next } }
    }),
  openCompare: (compare) => set({ compare }),
  updateCompare: (patch) => set((s) => (s.compare ? { compare: { ...s.compare, ...patch } } : s)),
  closeCompare: () => set({ compare: null }),
  openMix: (mix) => set({ mix, compare: null }),
  closeMix: () => set({ mix: null }),
  openRemix: (remix) => set({ remix }),
  closeRemix: () => set({ remix: null }),
}))
