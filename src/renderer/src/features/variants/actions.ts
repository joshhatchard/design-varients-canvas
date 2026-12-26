import type { Screen, ScreenId, VariantGroup, VariantGroupId, VariantId } from '@shared/types'
import { useProject } from '../../state/project-store'
import { applyVariant, reopenGroup, restoreVariant } from '../../state/generation'
import { useUI } from '../../state/ui-store'
import { emit } from '../../lib/event-bus'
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
      if (screen.currentVariantId) useVariantUI.getState().setSlot(groupId, 0)
      else useVariantUI.getState().clearSlot(groupId)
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
