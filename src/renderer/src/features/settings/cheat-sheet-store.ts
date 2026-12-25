import { create } from 'zustand'

/** Keyboard shortcut cheat sheet visibility. Open it from anywhere with `openShortcutCheatSheet()` or "?". */
export const useCheatSheet = create<{ open: boolean; setOpen(open: boolean): void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))

export const openShortcutCheatSheet = () => useCheatSheet.getState().setOpen(true)
