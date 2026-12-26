import { create } from 'zustand'
import type { ElementId, ScreenId, SettingsTab, TokenSection, VariantId } from '@shared/types'

export type Tool = 'move' | 'hand' | 'frame'
export type RightPanel = 'chat' | 'design' | 'inspect'

export interface ElementSelection {
  screenId: ScreenId
  variantId: VariantId
  elementId: ElementId
}

export type HomeSection = 'recents' | 'all' | 'systems' | 'templates' | 'trash'

interface UIState {
  route: { name: 'home' } | { name: 'project' }
  tool: Tool
  selectedScreenIds: ScreenId[]
  selectedElement: ElementSelection | null
  hoveredElement: ElementSelection | null
  leftPanelOpen: boolean
  leftPanelWidth: number
  rightPanelWidth: number
  rightPanel: RightPanel
  settings: { open: boolean; tab: SettingsTab }
  /** returnTo 'home': it was opened from the home screen, so closing goes back there. */
  designSystem: { open: boolean; section?: TokenSection; returnTo?: 'home' }
  /** The home screen's sidebar section, kept while you're in a project. */
  homeSection: HomeSection
  exportOpen: boolean
  interviewOpen: boolean

  goHome(): void
  goProject(): void
  setTool(t: Tool): void
  selectScreens(ids: ScreenId[]): void
  selectElement(sel: ElementSelection | null): void
  hoverElement(sel: ElementSelection | null): void
  setRightPanel(p: RightPanel): void
  toggleLeftPanel(): void
  setPanelWidth(side: 'left' | 'right', width: number): void
  openSettings(tab?: SettingsTab): void
  closeSettings(): void
  openDesignSystem(section?: TokenSection, returnTo?: 'home'): void
  setHomeSection(section: HomeSection): void
  closeDesignSystem(): void
  setExportOpen(open: boolean): void
  setInterviewOpen(open: boolean): void
}

export const useUI = create<UIState>()((set) => ({
  route: { name: 'home' },
  tool: 'move',
  selectedScreenIds: [],
  selectedElement: null,
  hoveredElement: null,
  leftPanelOpen: true,
  leftPanelWidth: Number(localStorage.getItem('dv.leftPanelWidth')) || 248,
  rightPanelWidth: Number(localStorage.getItem('dv.rightPanelWidth')) || 360,
  rightPanel: 'chat',
  settings: { open: false, tab: 'general' },
  designSystem: { open: false },
  homeSection: 'recents',
  exportOpen: false,
  interviewOpen: false,

  goHome: () =>
    set({
      route: { name: 'home' },
      selectedScreenIds: [],
      selectedElement: null,
      designSystem: { open: false },
    }),
  goProject: () => set({ route: { name: 'project' } }),
  setTool: (tool) => set({ tool }),
  selectScreens: (selectedScreenIds) => set({ selectedScreenIds, selectedElement: null }),
  selectElement: (selectedElement) =>
    set((s) => ({
      selectedElement,
      selectedScreenIds: selectedElement ? [selectedElement.screenId] : s.selectedScreenIds,
    })),
  hoverElement: (hoveredElement) => set({ hoveredElement }),
  setRightPanel: (rightPanel) => set({ rightPanel }),
  toggleLeftPanel: () => set((s) => ({ leftPanelOpen: !s.leftPanelOpen })),
  setPanelWidth: (side, width) => {
    localStorage.setItem(
      side === 'left' ? 'dv.leftPanelWidth' : 'dv.rightPanelWidth',
      String(width),
    )
    set(side === 'left' ? { leftPanelWidth: width } : { rightPanelWidth: width })
  },
  openSettings: (tab = 'general') => set({ settings: { open: true, tab } }),
  closeSettings: () => set((s) => ({ settings: { ...s.settings, open: false } })),
  openDesignSystem: (section, returnTo) => set({ designSystem: { open: true, section, returnTo } }),
  closeDesignSystem: () =>
    set((s) =>
      s.designSystem.returnTo === 'home'
        ? { designSystem: { open: false }, route: { name: 'home' }, selectedScreenIds: [] }
        : { designSystem: { open: false } },
    ),
  setHomeSection: (homeSection) => set({ homeSection }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setInterviewOpen: (interviewOpen) => set({ interviewOpen }),
}))
