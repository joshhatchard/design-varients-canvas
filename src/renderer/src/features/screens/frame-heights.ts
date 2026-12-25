import { useSyncExternalStore } from 'react'
import type { Screen, VariantId } from '@shared/types'

/**
 * How tall each rendered page really is, measured inside its frame.
 *
 * A screen's frame height is its device viewport (1024 for desktop). Pages are
 * usually longer than that, so canvas frames grow to their content: frames
 * report `contentHeight` (see frame-runtime.ts) and the canvas lays out with
 * `max(viewport, content)`. Keyed by variant and width, because the same page
 * at another width has another height.
 */
const MAX_HEIGHT = 20_000
const heights = new Map<string, number>()
const listeners = new Set<() => void>()
let version = 0

export function contentKey(variantId: VariantId | string, width: number): string {
  return `${variantId}@${Math.round(width)}`
}

export function setContentHeight(key: string, height: number): void {
  if (!Number.isFinite(height) || height <= 0) return
  const h = Math.min(MAX_HEIGHT, Math.ceil(height))
  if (heights.get(key) === h) return
  heights.set(key, h)
  version++
  listeners.forEach((l) => l())
}

export function getContentHeight(key: string): number | undefined {
  return heights.get(key)
}

export function clearContentHeights(): void {
  heights.clear()
  version++
  listeners.forEach((l) => l())
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Re-render when any measured height changes; read heights with the getters below. */
export function useContentHeights(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  )
}

/** A variant's height on the canvas: its viewport, or more if the page is longer. */
export function variantDisplayHeight(
  variantId: VariantId | undefined,
  width: number,
  viewport: number,
): number {
  if (!variantId) return viewport
  return Math.max(viewport, getContentHeight(contentKey(variantId, width)) ?? 0)
}

/** The screen's current page height on the canvas (the variant ScreenNode shows). */
export function screenDisplayHeight(screen: Screen): number {
  const id =
    screen.variants.find((v) => v.id === screen.currentVariantId)?.id ??
    [...screen.variants].reverse().find((v) => v.status === 'ready')?.id
  return variantDisplayHeight(id, screen.frame.width, screen.frame.height)
}
