import { create } from 'zustand'
import type { Project, ProjectId, ProjectSummary } from '@shared/types'
import { getBridge } from '../../platform'

interface Detail {
  updatedAt: string
  project: Project | null
}

interface HomeState {
  /** Full projects behind the home cards (for generated thumbnails and the design systems view). */
  details: Record<ProjectId, Detail>
  /** Loads any project whose cached copy is missing or older than its summary. */
  ensure(summaries: readonly ProjectSummary[]): Promise<void>
  forget(id: ProjectId): void
}

const inFlight = new Set<string>()

export const useHomeDetails = create<HomeState>()((set, get) => ({
  details: {},
  async ensure(summaries) {
    const stale = summaries.filter((s) => {
      const d = get().details[s.id]
      return (!d || d.updatedAt !== s.updatedAt) && !inFlight.has(`${s.id}@${s.updatedAt}`)
    })
    for (const s of stale) {
      const key = `${s.id}@${s.updatedAt}`
      inFlight.add(key)
      try {
        const project = await getBridge().projects.load(s.id)
        set((st) => ({ details: { ...st.details, [s.id]: { updatedAt: s.updatedAt, project } } }))
      } catch {
        set((st) => ({
          details: { ...st.details, [s.id]: { updatedAt: s.updatedAt, project: null } },
        }))
      } finally {
        inFlight.delete(key)
      }
    }
  },
  forget(id) {
    set((st) => {
      const details = { ...st.details }
      delete details[id]
      return { details }
    })
  },
}))
