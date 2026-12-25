import type { ChatMessage } from './chat'
import type { DesignSystem } from './design-system'
import type { IsoDate, ProjectId } from './ids'
import type { Screen } from './screen'

export interface CanvasViewport {
  /** Canvas-space point at the top-left of the viewport. */
  x: number
  y: number
  zoom: number
}

export const PROJECT_SCHEMA_VERSION = 1

/** The whole document. Persisted as one JSON file per project. */
export interface Project {
  schemaVersion: typeof PROJECT_SCHEMA_VERSION
  id: ProjectId
  name: string
  /** Has the design-system interview been completed? Drives onboarding. */
  onboarded: boolean
  designSystem: DesignSystem
  screens: Screen[]
  chat: ChatMessage[]
  viewport: CanvasViewport
  /** Small PNG data URL for the project home grid. */
  thumbnail?: string
  createdAt: IsoDate
  updatedAt: IsoDate
}

/** A deleted project waiting in the trash (restorable until pruned). */
export interface TrashedProjectSummary {
  /** Opaque handle for restore / deleteForever. */
  trashId: string
  id: ProjectId
  name: string
  screenCount: number
  thumbnail?: string
  deletedAt: IsoDate
}

/** Lightweight row for the project home. */
export interface ProjectSummary {
  id: ProjectId
  name: string
  screenCount: number
  thumbnail?: string
  updatedAt: IsoDate
}
