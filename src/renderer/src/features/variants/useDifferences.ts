import { useMemo } from 'react'
import type { ElementId, Variant } from '@shared/types'
import { describeDifferences } from './differences'

/** describeDifferences, recomputed only when an option's html or status changes. */
export function useDifferences(options: Variant[], elementId: ElementId | null): string[] {
  const key = options.map((v) => `${v.id}:${v.status}:${v.html.length}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => describeDifferences(options, elementId), [key, elementId])
}
