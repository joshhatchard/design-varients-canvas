import { ALL_SECTIONS } from '@shared/design-system/normalize'
import type {
  DesignGuideline,
  DesignSystemVersion,
  DesignTokens,
  TokenSection,
} from '@shared/types'
import { create } from 'zustand'
import { useUI } from '../../state/ui-store'

export type EditorTab =
  'overview' | TokenSection | 'presets' | 'import' | 'export' | 'guidelines' | 'history'

export type SectionTab = 'tokens' | 'variants' | 'history'

/**
 * A change waiting for review: before/after previews and a token diff the user
 * can untick. Presets, imports, options and prompt edits all use it.
 */
export interface Proposal {
  title: string
  /** Where it came from, e.g. "From your prompt". */
  source: string
  summary?: string
  prompt?: string
  section?: TokenSection
  before: DesignTokens
  after: DesignTokens
  /** Guidelines that replace the project rules when the whole system is applied. */
  guidelines?: DesignGuideline[]
  meta: { label: string; source: DesignSystemVersion['source'] }
  /** Extra work after applying (e.g. resolve the option group). */
  onApplied?: () => void
}

interface Host {
  id: string
  /** App-level hosts win over the panel's fallback host. */
  priority: number
}

interface EditorState {
  tab: EditorTab
  sectionTab: SectionTab
  proposal: Proposal | null
  /** Screen (or sample) used for previews; null = first available. */
  previewScreenId: string | null
  hosts: Host[]
  setTab(tab: EditorTab, sectionTab?: SectionTab): void
  setSectionTab(tab: SectionTab): void
  setProposal(p: Proposal | null): void
  setPreviewScreen(id: string | null): void
  /** Registers a host; returns the unregister function. */
  registerHost(id: string, priority?: number): () => void
}

export const useDsEditor = create<EditorState>()((set) => ({
  tab: 'overview',
  sectionTab: 'tokens',
  proposal: null,
  previewScreenId: null,
  hosts: [],
  setTab: (tab, sectionTab) => set((s) => ({ tab, sectionTab: sectionTab ?? s.sectionTab })),
  setSectionTab: (sectionTab) => set({ sectionTab }),
  setProposal: (proposal) => set({ proposal }),
  setPreviewScreen: (previewScreenId) => set({ previewScreenId }),
  registerHost: (id, priority = 1) => {
    set((s) => ({
      hosts: [...s.hosts.filter((h) => h.id !== id), { id, priority }].sort(
        (a, b) => b.priority - a.priority,
      ),
    }))
    return () => set((s) => ({ hosts: s.hosts.filter((h) => h.id !== id) }))
  },
}))

/** Opens the full editor on a tab (sections and library tabs alike). */
export function openEditor(tab?: EditorTab, sectionTab?: SectionTab): void {
  if (tab) useDsEditor.getState().setTab(tab, sectionTab)
  const isSection = !!tab && (ALL_SECTIONS as string[]).includes(tab)
  useUI.getState().openDesignSystem(isSection ? (tab as TokenSection) : undefined)
}
