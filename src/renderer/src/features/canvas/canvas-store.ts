import { create } from 'zustand'
import type { FrameRect } from '@shared/types'
import type { Guide } from './snapping'

/** Transient canvas state that is not part of the document (never saved). */
interface CanvasState {
  guides: Guide[]
  /** Marquee rectangle in canvas space while dragging one. */
  marquee: FrameRect | null
  showMinimap: boolean
  setGuides(g: Guide[]): void
  setMarquee(r: FrameRect | null): void
  toggleMinimap(): void
}

export const useCanvas = create<CanvasState>()((set) => ({
  guides: [],
  marquee: null,
  showMinimap: true,
  setGuides: (guides) => set({ guides }),
  setMarquee: (marquee) => set({ marquee }),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
}))
