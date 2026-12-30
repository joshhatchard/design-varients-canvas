import { getPreset } from '@shared/design-system/presets'
import { newDesignSystemId, nowIso } from '@shared/ids'
import type { DesignSystem, FrameRect, Project } from '@shared/types'
import { useProject } from '../../state/project-store'
import { runCanvasCommand } from './commands'
import { screenRects } from './drag'

const CARD_WIDTH = 280
const CARD_HEIGHT = 180
const CARD_GAP = 40

/** Keep the card column clear of screens, open variants, and notes. */
export function designSystemColumnX(p: Project | null): number {
  let left = 0
  for (const screen of p?.screens ?? [])
    for (const rect of screenRects(screen)) left = Math.min(left, rect.x)
  for (const note of p?.notes ?? []) left = Math.min(left, note.x)
  return left - CARD_WIDTH - 160
}

export function designSystemRect(index: number, x: number): FrameRect {
  return {
    x,
    y: index * (CARD_HEIGHT + CARD_GAP),
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  }
}

export function designSystemRects(p: Project): FrameRect[] {
  const x = designSystemColumnX(p)
  return [p.designSystem, ...(p.designSystems ?? [])].map((_, i) => designSystemRect(i, x))
}

/**
 * Adds an alternative design system, from a preset or (without one) as a copy
 * of the current system, and brings its card into view.
 */
export function createCanvasDesignSystem(presetId?: string): void {
  const p = useProject.getState().project
  if (!p) return
  const preset = presetId ? getPreset(presetId) : undefined
  const current = p.designSystem
  const others = p.designSystems ?? []
  const names = new Set([current, ...others].map((d) => d.name))
  const base = preset?.name ?? `${current.name} copy`
  let name = base
  for (let n = 2; names.has(name); n++) name = `${base} ${n}`
  const system: DesignSystem = {
    id: newDesignSystemId(),
    name,
    tokens: structuredClone(preset?.tokens ?? current.tokens),
    brief: structuredClone(current.brief),
    guidelines: preset ? [] : structuredClone(current.guidelines),
    variantGroups: [],
    updatedAt: nowIso(),
  }
  useProject.getState().addDesignSystem(system)
  runCanvasCommand('zoomToRect', designSystemRect(others.length + 1, designSystemColumnX(p)))
}
