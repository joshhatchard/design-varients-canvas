import { create } from 'zustand'
import type { ElementId, FrameRect, ScreenId, VariantId } from '@shared/types'
import type { Guide } from './snapping'

/** What a right-click menu acts on. */
export type MenuTarget =
  | { kind: 'canvas' }
  | { kind: 'screen'; screenId: ScreenId }
  | { kind: 'element'; screenId: ScreenId; variantId: VariantId; elementId: ElementId }

export interface ContextMenuState {
  /** Client (window) coordinates of the click. */
  x: number
  y: number
  target: MenuTarget
}

/** Transient canvas state that is not part of the document (never saved). */
interface CanvasState {
  guides: Guide[]
  /** Marquee rectangle in canvas space while dragging one. */
  marquee: FrameRect | null
  showMinimap: boolean
  showRulers: boolean
  contextMenu: ContextMenuState | null
  /** Screen whose name is being edited on the canvas. */
  renamingScreenId: ScreenId | null
  setGuides(g: Guide[]): void
  setMarquee(r: FrameRect | null): void
  toggleMinimap(): void
  toggleRulers(): void
  openContextMenu(m: ContextMenuState): void
  closeContextMenu(): void
  setRenaming(id: ScreenId | null): void
}

export const useCanvas = create<CanvasState>()((set) => ({
  guides: [],
  marquee: null,
  showMinimap: true,
  showRulers: false,
  contextMenu: null,
  renamingScreenId: null,
  setGuides: (guides) => set({ guides }),
  setMarquee: (marquee) => set({ marquee }),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  toggleRulers: () => set((s) => ({ showRulers: !s.showRulers })),
  openContextMenu: (contextMenu) => set({ contextMenu }),
  closeContextMenu: () => set({ contextMenu: null }),
  setRenaming: (renamingScreenId) => set({ renamingScreenId }),
}))
