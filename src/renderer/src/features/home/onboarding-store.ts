import { create } from 'zustand'

/** The "Connect an AI engine" setup view (Figma 1.3). Opened from home, or from Settings > Appearance > Welcome tour. */
export const useOnboarding = create<{ open: boolean; setOpen(open: boolean): void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))

export const openEngineSetup = () => useOnboarding.getState().setOpen(true)
