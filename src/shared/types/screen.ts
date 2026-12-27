import type { ElementId, IsoDate, ScreenId, VariantGroupId, VariantId } from './ids'

export type DevicePreset = 'desktop' | 'laptop' | 'tablet' | 'mobile'

export interface FrameRect {
  /** Canvas-space position of the frame's top-left corner. */
  x: number
  y: number
  width: number
  /** Height of the frame viewport; content may scroll inside it. */
  height: number
}

export const DEVICE_SIZES: Record<DevicePreset, { width: number; height: number }> = {
  desktop: { width: 1440, height: 1024 },
  laptop: { width: 1280, height: 832 },
  tablet: { width: 834, height: 1194 },
  mobile: { width: 390, height: 844 },
}

/**
 * A generated version of a screen. `html` is the screen body: a single root
 * element of Tailwind-styled HTML where every element carries a stable
 * `data-dv-id="el_..."` attribute (see shared/html/element-ids.ts).
 */
export interface Variant {
  id: VariantId
  screenId: ScreenId
  label: string
  html: string
  /** One-line description of the idea behind this variant, from the AI. */
  rationale?: string
  /** Set once the planning step has named this option (it is then waiting for its code). */
  planned?: boolean
  /**
   * Microflows only: the prototype script (vanilla JS) that makes this version
   * play as a working mini prototype. Stored apart from `html`, which stays
   * script-free; it only ever runs in the sandboxed prototype frame
   * (shared/microflows/prototype.ts). Absent: the declarative vocabulary (or
   * nothing) drives the interaction.
   */
  script?: string
  source: VariantSource
  status: 'pending' | 'streaming' | 'ready' | 'error'
  error?: string
  createdAt: IsoDate
}

export type VariantSource =
  | { kind: 'generate'; prompt: string }
  | { kind: 'element'; prompt: string; parentVariantId: VariantId; elementId: ElementId }
  | { kind: 'edit'; prompt: string; parentVariantId: VariantId }
  | { kind: 'manual'; parentVariantId?: VariantId }
  | { kind: 'import' }

/** One option used in a remix, and what the user liked about it ("Hero, calmer colours"). */
export interface RemixPick {
  variantId: VariantId
  keep: string
}

export type VariantScope = { kind: 'screen' } | { kind: 'element'; elementId: ElementId }

/**
 * A batch of N alternatives produced by one request. The canvas shows an open
 * group as a row of frames beside the screen; picking one sets it current.
 */
export interface VariantGroup {
  id: VariantGroupId
  screenId: ScreenId
  scope: VariantScope
  prompt: string
  /** Variant the group was generated from (absent for a brand-new screen). */
  baseVariantId?: VariantId
  variantIds: VariantId[]
  status: 'generating' | 'open' | 'resolved' | 'cancelled' | 'error'
  chosenVariantId?: VariantId
  /** Set when the group is a remix of earlier options, so it can be made again. */
  remix?: RemixPick[]
  createdAt: IsoDate
}

/** Answers from the per-page interview that runs before a new screen is generated. */
export interface PageBrief {
  purpose: string
  sections: string[]
  content: Record<string, string>
  notes?: string
}

/**
 * What a frame holds. 'screen' (the default; absent in older files) is a page.
 * 'microflow' is a small frame holding one live interaction: a working mini
 * prototype (html plus `Variant.script`, shared/microflows/prototype.ts), or
 * the older declarative vocabulary (shared/microflows/vocabulary.ts).
 */
export type ScreenKind = 'screen' | 'microflow'

/** Default frame size for a new microflow. */
export const MICROFLOW_SIZE = { width: 480, height: 360 } as const

export interface Screen {
  id: ScreenId
  name: string
  /** Absent means 'screen'. */
  kind?: ScreenKind
  device: DevicePreset | 'custom'
  frame: FrameRect
  brief?: PageBrief
  /** Every variant ever made for this screen, newest last. */
  variants: Variant[]
  /** The variant shown as "the" screen. Undefined until the first pick. */
  currentVariantId?: VariantId
  variantGroups: VariantGroup[]
  createdAt: IsoDate
  updatedAt: IsoDate
}

/** Is this frame a microflow (one live interaction) rather than a page? */
export function isMicroflow(screen: Pick<Screen, 'kind'> | null | undefined): boolean {
  return screen?.kind === 'microflow'
}
