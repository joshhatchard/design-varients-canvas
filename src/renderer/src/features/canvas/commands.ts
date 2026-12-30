import type { FrameRect } from '@shared/types'

/**
 * Imperative canvas commands. The mounted <Canvas> registers itself; shortcuts,
 * menus and other modules call `runCanvasCommand` without importing the canvas.
 */
export interface CanvasCommands {
  zoomIn(): void
  zoomOut(): void
  zoomTo(zoom: number): void
  zoomToFit(): void
  zoomToSelection(): void
  /** Brings a canvas-space rect into view. */
  zoomToRect(rect: FrameRect): void
}

let current: CanvasCommands | null = null

export function registerCanvasCommands(c: CanvasCommands): () => void {
  current = c
  return () => {
    if (current === c) current = null
  }
}

export function runCanvasCommand<K extends keyof CanvasCommands>(
  name: K,
  ...args: Parameters<CanvasCommands[K]>
): boolean {
  if (!current) return false
  ;(current[name] as (...a: unknown[]) => void)(...args)
  return true
}
