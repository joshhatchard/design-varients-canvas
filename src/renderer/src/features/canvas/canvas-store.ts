import { create } from 'zustand'
import type { DevicePreset, ElementId, FrameRect, NoteId, ScreenId, VariantId } from '@shared/types'
import type { CopiedElement } from '@shared/html/edit'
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

/** The selected element's box in canvas space (reported by its frame), for floating UI. */
export interface SelectionBox {
  screenId: ScreenId
  elementId: ElementId
  rect: FrameRect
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
  /** The frame, shape or text box being drawn, in canvas space. */
  frameDraft: FrameRect | null
  /** Size a click with the frame tool makes (Desktop by default). */
  framePreset: Exclude<DevicePreset, 'laptop'>
  /** The quick-insert block menu by the selection. */
  insertMenuOpen: boolean
  selectionBox: SelectionBox | null
  /** An element whose text is being edited inline (hides floating UI). */
  editingText: { screenId: ScreenId; elementId: ElementId } | null
  /** New text to open for typing as soon as its frame shows it. */
  pendingText: { screenId: ScreenId; elementId: ElementId } | null
  /**
   * Microflows switched to edit (select elements) instead of play (clicks run
   * the interaction, the default). Per session, never saved.
   */
  flowEditIds: ScreenId[]
  /** The "New microflow" template picker. */
  flowPickerOpen: boolean
  /** The sticky note or comment open for typing (a fresh one opens straight away). */
  editingNoteId: NoteId | null
  /** The element last copied with ⌘C, for ⌘V. */
  copiedElement: CopiedElement | null
  setGuides(g: Guide[]): void
  setMarquee(r: FrameRect | null): void
  toggleMinimap(): void
  toggleRulers(): void
  openContextMenu(m: ContextMenuState): void
  closeContextMenu(): void
  setRenaming(id: ScreenId | null): void
  setFrameDraft(r: FrameRect | null): void
  setFramePreset(p: CanvasState['framePreset']): void
  setInsertMenu(open: boolean): void
  setSelectionBox(b: SelectionBox | null): void
  setEditingText(e: CanvasState['editingText']): void
  setPendingText(p: CanvasState['pendingText']): void
  setFlowEditing(id: ScreenId, editing: boolean): void
  setFlowPicker(open: boolean): void
  setEditingNote(id: NoteId | null): void
  setCopiedElement(c: CopiedElement | null): void
}

export const useCanvas = create<CanvasState>()((set) => ({
  guides: [],
  marquee: null,
  // Simple chrome by default: the minimap and rulers are a click away in the zoom menu.
  showMinimap: false,
  showRulers: false,
  contextMenu: null,
  renamingScreenId: null,
  frameDraft: null,
  framePreset: 'desktop',
  insertMenuOpen: false,
  selectionBox: null,
  editingText: null,
  pendingText: null,
  flowEditIds: [],
  flowPickerOpen: false,
  editingNoteId: null,
  copiedElement: null,
  setGuides: (guides) => set({ guides }),
  setMarquee: (marquee) => set({ marquee }),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  toggleRulers: () => set((s) => ({ showRulers: !s.showRulers })),
  openContextMenu: (contextMenu) => set({ contextMenu }),
  closeContextMenu: () => set({ contextMenu: null }),
  setRenaming: (renamingScreenId) => set({ renamingScreenId }),
  setFrameDraft: (frameDraft) => set({ frameDraft }),
  setFramePreset: (framePreset) => set({ framePreset }),
  setInsertMenu: (insertMenuOpen) => set({ insertMenuOpen }),
  setSelectionBox: (selectionBox) => set({ selectionBox }),
  setEditingText: (editingText) => set({ editingText }),
  setPendingText: (pendingText) => set({ pendingText }),
  setFlowEditing: (id, editing) =>
    set((s) => ({
      flowEditIds: editing
        ? s.flowEditIds.includes(id)
          ? s.flowEditIds
          : [...s.flowEditIds, id]
        : s.flowEditIds.filter((x) => x !== id),
    })),
  setFlowPicker: (flowPickerOpen) => set({ flowPickerOpen }),
  setEditingNote: (editingNoteId) => set({ editingNoteId }),
  setCopiedElement: (copiedElement) => set({ copiedElement }),
}))
