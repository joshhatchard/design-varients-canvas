import { useMemo } from 'react'
import { create } from 'zustand'
import type { Project, ProjectSummary } from '@shared/types'
import { getBridge } from '../platform'
import { groupDesignSystems } from '../features/home/design-systems'
import { useHomeDetails } from '../features/home/home-store'

interface ProjectsListState {
  /** Saved projects (null until the first load). Shared by the sidebar and home. */
  projects: ProjectSummary[] | null
  trashCount: number
  refresh(): Promise<void>
  setTrashCount(n: number): void
}

const EMPTY: ProjectSummary[] = []
let seq = 0

export const useProjectsList = create<ProjectsListState>()((set) => ({
  projects: null,
  trashCount: 0,
  refresh: async () => {
    const id = ++seq
    const bridge = getBridge()
    try {
      const [rows, trash] = await Promise.all([
        bridge.projects.list(),
        bridge.projects.listTrash().catch(() => null),
      ])
      // A later refresh started while this one ran: let it win.
      if (id !== seq) return
      set(trash ? { projects: rows, trashCount: trash.length } : { projects: rows })
      void useHomeDetails.getState().ensure(rows)
    } catch {
      // Keep what we had; the next refresh tries again.
    }
  },
  setTrashCount: (trashCount) => set({ trashCount }),
}))

/** Saved projects, never null (empty while loading). */
export function useProjectRows(): ProjectSummary[] {
  return useProjectsList((s) => s.projects) ?? EMPTY
}

/** Recently edited first. */
export function byRecent(rows: readonly ProjectSummary[]): ProjectSummary[] {
  return [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** Design systems across the saved projects (one per distinct token set). */
export function useDesignSystemGroups() {
  const rows = useProjectRows()
  const details = useHomeDetails((s) => s.details)
  return useMemo(
    () =>
      groupDesignSystems(rows.map((s) => details[s.id]?.project).filter((p): p is Project => !!p)),
    [rows, details],
  )
}
