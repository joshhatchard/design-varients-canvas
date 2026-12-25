import { create } from 'zustand'
import type { ElementId, ScreenId, SettingsTab, TokenSection, VariantId } from '@shared/types'

export type Tool = 'move' | 'hand' | 'frame'
export type RightPanel = 'chat' | 'design' | 'inspect'

export interface ElementSelection {
  screenId: ScreenId
  variantId: VariantId
  elementId: ElementId
}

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
  designSystem: { open: boolean; section?: TokenSection }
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
  openDesignSystem(section?: TokenSection): void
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
  leftPanelWidth: Number(localStorage.getItem('dv.leftPanelWidth')) || 240,
  rightPanelWidth: Number(localStorage.getItem('dv.rightPanelWidth')) || 320,
  rightPanel: 'chat',
  settings: { open: false, tab: 'general' },
  designSystem: { open: false },
  exportOpen: false,
  interviewOpen: false,

  goHome: () => set({ route: { name: 'home' }, selectedScreenIds: [], selectedElement: null }),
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
  openDesignSystem: (section) => set({ designSystem: { open: true, section } }),
  closeDesignSystem: () => set({ designSystem: { open: false } }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setInterviewOpen: (interviewOpen) => set({ interviewOpen }),
}))
