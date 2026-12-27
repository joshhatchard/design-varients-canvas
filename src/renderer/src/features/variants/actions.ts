import type {
  Screen,
  ScreenId,
  Variant,
  VariantGroup,
  VariantGroupId,
  VariantId,
} from '@shared/types'
import { useProject } from '../../state/project-store'
import {
  applyVariant,
  keepVariantsAsFrames,
  reopenGroup,
  restoreVariant,
} from '../../state/generation'
import { useUI } from '../../state/ui-store'
import { emit } from '../../lib/event-bus'
import { runCanvasCommand } from '../canvas/commands'
import { defaultSlot, groupTitle, groupVariants, openGroupOf } from './model'
import { useVariantUI } from './variant-ui'

/**
 * UI-level actions shared by the canvas strip, the tray, compare mode, the
 * inspect panel and the keyboard. They wrap generation.ts and keep the
 * ephemeral flip/compare state in step.
 */

export function pickOption(screenId: ScreenId, groupId: VariantGroupId, variantId: VariantId) {
  const id = applyVariant(screenId, groupId, variantId)
  if (id) useVariantUI.getState().clearSlot(groupId)
  return id
}

/**
 * What confirming the panel keeps: the ticked options (two or more are saved as
 * frames), or the option on show when none is ticked.
 */
export function optionsToKeep(screen: Screen, group: VariantGroup): Variant[] {
  const options = groupVariants(screen, group)
  const ticked = useVariantUI.getState().chosen[group.id] ?? []
  const chosen = options.filter((v) => v.status === 'ready' && ticked.includes(v.id))
  if (chosen.length) return chosen
  const shown = options[slotFor(screen, group) - 1]
  return shown?.status === 'ready' ? [shown] : []
}

/** Confirm the panel: one option goes onto the screen, several become separate frames. */
export function confirmOptions(screen: Screen, group: VariantGroup) {
  const ids = optionsToKeep(screen, group).map((v) => v.id)
  if (ids.length < 2) {
    if (ids[0]) pickOption(screen.id, group.id, ids[0])
    return
  }
  const frames = keepVariantsAsFrames(screen.id, group.id, ids)
  useVariantUI.getState().clearSlot(group.id)
  useUI.getState().selectScreens(frames)
  runCanvasCommand('zoomToSelection')
}

/**
 * Show a set of variants again, even after it was cancelled or picked from. The
 * screen keeps its current version on show until an option is flipped to or
 * confirmed. A set still generating on the screen is never stopped for this.
 */
export function showGroup(screenId: ScreenId, groupId: VariantGroupId) {
  const screen = useProject.getState().project?.screens.find((s) => s.id === screenId)
  if (!screen) return
  // The panel follows the selection, so another screen's open set can't take its place.
  const { selectedScreenIds, selectScreens } = useUI.getState()
  if (selectedScreenIds.length !== 1 || selectedScreenIds[0] !== screenId) selectScreens([screenId])

  if (openGroupOf(screen)?.id !== groupId) {
    if (screen.variantGroups.some((g) => g.id !== groupId && g.status === 'generating')) {
      emit({
        type: 'toast',
        level: 'info',
        message: 'New variants are still being made. Open the earlier ones when they finish.',
      })
    } else if (reopenGroup(screenId, groupId)) {
      useVariantUI.getState().clearSlot(groupId)
      if (screen.currentVariantId) useVariantUI.getState().setSlot(groupId, 0)
      return
    }
  }
  emit({ type: 'canvas/focus-group', screenId, groupId })
}

/** Current flip slot for a group, clamped to the options that exist. */
export function slotFor(screen: Screen, group: VariantGroup): number {
  const stored = useVariantUI.getState().slots[group.id]
  const n = group.variantIds.length
  if (stored === undefined) return defaultSlot(screen, group)
  return Math.max(0, Math.min(n, stored))
}

/** Compare every option of a group side by side, with the current version first. */
export function compareGroup(screen: Screen, group: VariantGroup) {
  const ids = groupVariants(screen, group)
    .filter((v) => v.status === 'ready')
    .map((v) => v.id)
  const current = screen.currentVariantId
  useVariantUI.getState().openCompare({
    screenId: screen.id,
    groupId: group.id,
    variantIds: current && !ids.includes(current) ? [current, ...ids] : ids,
    title: groupTitle(group),
  })
}

/** Compare one version from history with the current one. */
export function compareWithCurrent(screen: Screen, variantId: VariantId) {
  const current = screen.currentVariantId
  useVariantUI.getState().openCompare({
    screenId: screen.id,
    variantIds: current && current !== variantId ? [current, variantId] : [variantId],
    title: `Compare with current · ${screen.name}`,
  })
}

/**
 * Pick column `variantId` in compare mode: resolves the group when the column
 * belongs to it, otherwise restores that version. Closes compare.
 */
export function pickFromCompare(variantId: VariantId) {
  const c = useVariantUI.getState().compare
  if (!c) return
  const screen = useProject.getState().project?.screens.find((s) => s.id === c.screenId)
  const group = c.groupId ? screen?.variantGroups.find((g) => g.id === c.groupId) : undefined
  if (group?.variantIds.includes(variantId)) pickOption(c.screenId, group.id, variantId)
  else restoreVariant(c.screenId, variantId)
  useVariantUI.getState().closeCompare()
}

/** Columns that number keys pick in compare mode: every column except the current version. */
export function pickableColumns(screen: Screen, variantIds: VariantId[]): VariantId[] {
  return variantIds.filter((id) => id !== screen.currentVariantId)
}

/** Open the mix dialog for a group's ready options (needs at least two). */
export function mixGroup(screen: Screen, group: VariantGroup) {
  const ids = groupVariants(screen, group)
    .filter((v) => v.status === 'ready')
    .map((v) => v.id)
  if (ids.length < 2) return false
  useVariantUI.getState().openMix({ screenId: screen.id, groupId: group.id, variantIds: ids })
  return true
}
