import type { ScreenId } from '@shared/types'
import { useCanvas } from '../canvas/canvas-store'

/** Is this microflow in edit mode (select elements) rather than play mode (the default)? */
export function useFlowEditing(screenId: ScreenId): boolean {
  return useCanvas((s) => s.flowEditIds.includes(screenId))
}
