import { getPreset } from '@shared/design-system/presets'
import { newDesignSystemId, nowIso } from '@shared/ids'
import type { DesignSystem, FrameRect, Project } from '@shared/types'
import { useProject } from '../../state/project-store'
import { runCanvasCommand } from './commands'

const CARD_WIDTH = 280
const CARD_HEIGHT = 180
const CARD_GAP = 40

/**
 * Design system cards sit in a column left of where the first screen lands:
 * the current system on top, then the alternatives.
 */
export function designSystemRect(index: number): FrameRect {
  return {
    x: -(CARD_WIDTH + 160),
    y: index * (CARD_HEIGHT + CARD_GAP),
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  }
}

export function designSystemRects(p: Project): FrameRect[] {
  return [p.designSystem, ...(p.designSystems ?? [])].map((_, i) => designSystemRect(i))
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
  runCanvasCommand('zoomToRect', designSystemRect(others.length + 1))
}
