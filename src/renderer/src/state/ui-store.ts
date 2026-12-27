import { create } from 'zustand'
import type { ElementId, ScreenId, SettingsTab, TokenSection, VariantId } from '@shared/types'

export type Tool = 'move' | 'hand' | 'frame' | 'rect' | 'ellipse' | 'text' | 'sticky' | 'comment'
/**
 * The right panel is only the agent chat now. 'design' and 'inspect' stay in
 * the type so older callers compile: 'design' opens the design system editor
 * window instead, 'inspect' shows the chat.
 */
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
  /** The app sidebar (home and projects). */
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
  /** Go to a home section from anywhere (the sidebar's nav). */
  openHomeSection(section: HomeSection): void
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
  leftPanelOpen: localStorage.getItem('dv.sidebarOpen') !== '0',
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
  setRightPanel: (p) =>
    set(
      p === 'design'
        ? { rightPanel: 'chat', designSystem: { open: true } }
        : { rightPanel: 'chat' },
    ),
  toggleLeftPanel: () =>
    set((s) => {
      localStorage.setItem('dv.sidebarOpen', s.leftPanelOpen ? '0' : '1')
      return { leftPanelOpen: !s.leftPanelOpen }
    }),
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
  openHomeSection: (homeSection) =>
    set({
      homeSection,
      route: { name: 'home' },
      selectedScreenIds: [],
      selectedElement: null,
      designSystem: { open: false },
    }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setInterviewOpen: (interviewOpen) => set({ interviewOpen }),
}))
