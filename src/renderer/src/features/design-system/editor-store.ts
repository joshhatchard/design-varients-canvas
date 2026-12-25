import { ALL_SECTIONS } from '@shared/design-system/normalize'
import type { DesignTokens, TokenSection } from '@shared/types'
import { create } from 'zustand'
import { useUI } from '../../state/ui-store'

export type EditorTab = TokenSection | 'explore' | 'presets' | 'import' | 'export' | 'guidelines'

export interface PreviewDraft {
  label: string
  tokens: DesignTokens
  /** Applies the draft to the real system. */
  apply: () => void
}

/**
 * Editor-local UI state: which tab is open, and an optional draft token set
 * shown in the preview column (a preset, an import or a candidate) before the
 * user applies it.
 */
interface EditorState {
  tab: EditorTab
  draft: PreviewDraft | null
  /** Mounted editor hosts; only the first renders the editor. */
  hosts: string[]
  setTab(tab: EditorTab): void
  previewDraft(draft: PreviewDraft | null): void
  /** Registers a host; returns the unregister function. */
  registerHost(id: string): () => void
}

export const useDsEditor = create<EditorState>()((set) => ({
  tab: 'colors',
  draft: null,
  hosts: [],
  setTab: (tab) => set({ tab }),
  previewDraft: (draft) => set({ draft }),
  registerHost: (id) => {
    set((s) => ({ hosts: [...s.hosts.filter((h) => h !== id), id] }))
    return () => set((s) => ({ hosts: s.hosts.filter((h) => h !== id) }))
  },
}))

/** Opens the full editor on a tab (sections and library tabs alike). */
export function openEditor(tab?: EditorTab): void {
  if (tab) useDsEditor.getState().setTab(tab)
  const isSection = !!tab && (ALL_SECTIONS as string[]).includes(tab)
  useUI.getState().openDesignSystem(isSection ? (tab as TokenSection) : undefined)
}
