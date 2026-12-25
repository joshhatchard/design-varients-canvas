import { useSyncExternalStore } from 'react'
import type { FrameSnapshot } from './snapshot'

/**
 * In-memory snapshot cache keyed by frame id (most recent first, capped).
 * Live ScreenFrames write to it; ScreenSnapshot reads from it.
 */
const MAX = 120
const snapshots = new Map<string, FrameSnapshot>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function setSnapshot(frameId: string, snap: FrameSnapshot): void {
  snapshots.delete(frameId)
  snapshots.set(frameId, snap)
  while (snapshots.size > MAX) snapshots.delete(snapshots.keys().next().value!)
  notify()
}

export function getSnapshot(frameId: string): FrameSnapshot | undefined {
  return snapshots.get(frameId)
}

export function deleteSnapshot(frameId: string): void {
  if (snapshots.delete(frameId)) notify()
}

export function clearSnapshots(): void {
  snapshots.clear()
  notify()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The latest snapshot for a frame, re-rendering when it changes. */
export function useFrameSnapshot(frameId: string): FrameSnapshot | undefined {
  return useSyncExternalStore(
    subscribe,
    () => snapshots.get(frameId),
    () => snapshots.get(frameId),
  )
}
