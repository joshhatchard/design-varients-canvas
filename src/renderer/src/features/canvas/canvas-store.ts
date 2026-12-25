import { create } from 'zustand'
import type { FrameRect } from '@shared/types'
import type { Guide } from './snapping'

/** Transient canvas state that is not part of the document (never saved). */
interface CanvasState {
  guides: Guide[]
  /** Marquee rectangle in canvas space while dragging one. */
  marquee: FrameRect | null
  showMinimap: boolean
  showRulers: boolean
  setGuides(g: Guide[]): void
  setMarquee(r: FrameRect | null): void
  toggleMinimap(): void
  toggleRulers(): void
}

export const useCanvas = create<CanvasState>()((set) => ({
  guides: [],
  marquee: null,
  showMinimap: true,
  showRulers: false,
  setGuides: (guides) => set({ guides }),
  setMarquee: (marquee) => set({ marquee }),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  toggleRulers: () => set((s) => ({ showRulers: !s.showRulers })),
}))
