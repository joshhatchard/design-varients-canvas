import type { ChatMessage } from './chat'
import type { DesignSystem } from './design-system'
import type { IsoDate, NoteId, ProjectId } from './ids'
import type { Screen } from './screen'

export interface CanvasViewport {
  /** Canvas-space point at the top-left of the viewport. */
  x: number
  y: number
  zoom: number
}

export const NOTE_COLORS = ['yellow', 'pink', 'blue', 'green'] as const
export type NoteColor = (typeof NOTE_COLORS)[number]

/**
 * Something written on the canvas itself, not part of any screen: a sticky
 * note (a coloured card that scales with the canvas) or a comment (a pin that
 * stays the same size, with its text in a bubble). Positions are canvas space.
 */
export interface CanvasNote {
  id: NoteId
  kind: 'sticky' | 'comment'
  x: number
  y: number
  text: string
  /** Sticky notes only. */
  color?: NoteColor
  /** Comments only: resolved comments show as a small faded pin. */
  resolved?: boolean
  createdAt: IsoDate
}

export const PROJECT_SCHEMA_VERSION = 2

/** Where a new project's view starts: far enough left to show the design system card. */
export const DEFAULT_PROJECT_VIEWPORT: CanvasViewport = { x: -520, y: -80, zoom: 0.5 }

/** The whole document. Persisted as one JSON file per project. */
export interface Project {
  schemaVersion: typeof PROJECT_SCHEMA_VERSION
  id: ProjectId
  name: string
  /** Has the design-system interview been completed? Drives onboarding. */
  onboarded: boolean
  designSystem: DesignSystem
  /** Alternative looks shown on the canvas beside the current system (absent in older files). */
  designSystems?: DesignSystem[]
  screens: Screen[]
  /** Sticky notes and comments on the canvas (absent in older files). */
  notes?: CanvasNote[]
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
