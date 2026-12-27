import { useEffect } from 'react'
import type { Screen, VariantGroup } from '@shared/types'
import { emit } from '../../lib/event-bus'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import {
  confirmOptions,
  optionsToKeep,
  pickableColumns,
  pickFromCompare,
  pickOption,
  slotFor,
} from './actions'
import { activeGroupFor, cycleSlot, defaultSlot, groupVariants } from './model'
import { useVariantUI } from './variant-ui'

/** React view of a group's flip slot (0 = original, 1..N = option). */
export function useFlipSlot(screen: Screen, group: VariantGroup): [number, (slot: number) => void] {
  const stored = useVariantUI((s) => s.slots[group.id])
  const setSlot = useVariantUI((s) => s.setSlot)
  const n = group.variantIds.length
  const slot = stored === undefined ? defaultSlot(screen, group) : Math.max(0, Math.min(n, stored))
  return [slot, (s: number) => setSlot(group.id, s)]
}

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}

/** An open menu uses arrows and Enter itself. */
function inMenu(t: EventTarget | null): boolean {
  return t instanceof Element && !!t.closest('[role="menu"]')
}

/**
 * Keyboard for variants, on the active group (selected screen's open group,
 * else the newest open group):
 *   1..9   pick option A, B, C…
 *   ← / →  flip options in place on the screen (original included)
 *   Enter  confirm the ticked options, else the one currently flipped in
 *   G      bring the group into view
 * In compare mode 1..9 pick a column (the current version doesn't count),
 * ← → move the focus between columns, Enter picks the focused one and Esc
 * closes it; compare is modal, so other shortcuts are held back meanwhile.
 *
 * Listens in the capture phase and stops keys it uses, so while options are
 * open ← / → flip instead of nudging the screen (app/useShortcuts.ts).
 * Keys typed inside a screen iframe don't reach the app window.
 */
export function useVariantKeys(): void {
  useEffect(() => {
    const take = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
    }
    const h = (e: KeyboardEvent) => {
      if (isTyping(e.target) || inMenu(e.target)) return
      // The mix and remix dialogs handle their own keys (and keep them from the app).
      if (useVariantUI.getState().mix || useVariantUI.getState().remix) return
      const project = useProject.getState().project
      const compare = useVariantUI.getState().compare

      if (compare) {
        take(e)
        const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]
        const ui = useVariantUI.getState()
        const screen = project?.screens.find((s) => s.id === compare.screenId)
        const cols = screen ? pickableColumns(screen, compare.variantIds) : []
        const plain = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey
        if (e.key === 'Escape') ui.closeCompare()
        else if (digit && plain) {
          const id = cols[Number(digit) - 1]
          if (id) pickFromCompare(id)
        } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && cols.length) {
          const step = e.key === 'ArrowRight' ? 1 : -1
          const at = compare.focus ?? -1
          ui.updateCompare({ focus: (((at + step) % cols.length) + cols.length) % cols.length })
        } else if (e.key === 'Enter' && compare.focus !== undefined) {
          const id = cols[compare.focus]
          if (id) pickFromCompare(id)
        }
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]

      const active = activeGroupFor(project, useUI.getState().selectedScreenIds)
      if (!active) return
      const { screen, group } = active
      const options = groupVariants(screen, group)

      if (digit) {
        const v = options[Number(digit) - 1]
        if (v?.status !== 'ready') return
        take(e)
        pickOption(screen.id, group.id, v.id)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        take(e)
        const next = cycleSlot(
          slotFor(screen, group),
          group.variantIds.length,
          e.key === 'ArrowRight' ? 1 : -1,
        )
        useVariantUI.getState().setSlot(group.id, next)
      } else if (e.key === 'Enter') {
        if (!optionsToKeep(screen, group).length) return
        take(e)
        confirmOptions(screen, group)
      } else if (e.key === 'g' || e.key === 'G') {
        take(e)
        emit({ type: 'canvas/focus-group', screenId: screen.id, groupId: group.id })
      }
    }
    window.addEventListener('keydown', h, { capture: true })
    return () => window.removeEventListener('keydown', h, { capture: true })
  }, [])
}
