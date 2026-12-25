import { create } from 'zustand'

/**
 * Autosave controller: debounced, never overlapping, retried on failure.
 *
 * - `schedule(doc)` after every change. Saves `delayMs` after the last change,
 *   but at least every `maxWaitMs` while changes keep coming (streaming), so a
 *   long generation is still saved along the way.
 * - Only one save runs at a time; changes made during a save are saved right
 *   after it with the newest document.
 * - A failed save keeps the document pending and retries with backoff.
 * - A document with a different key (another project) flushes the previous one
 *   first, so switching projects never drops unsaved work.
 * - `flush()` saves now and resolves when everything pending is on disk (call
 *   it before closing a project or the window).
 *
 * Plain TypeScript with injectable timers so it is fully unit-testable; React
 * wiring lives in app/useAutosave.ts.
 */
export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export interface SaveStatus {
  state: SaveState
  lastSavedAt?: number
  error?: string
}

export interface AutosaveOptions<T> {
  save: (doc: T) => Promise<void>
  /** Identity of a document (project id). Defaults to treating every doc as the same. */
  keyOf?: (doc: T) => string
  delayMs?: number
  maxWaitMs?: number
  /** Delays between retries after a failed save; the last one repeats. */
  retryMs?: number[]
  onSaved?: (doc: T) => void
  onStatus?: (status: SaveStatus) => void
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

export interface AutosaveController<T> {
  schedule(doc: T): void
  flush(): Promise<void>
  /** Drops anything pending without saving. */
  cancel(): void
  status(): SaveStatus
  dispose(): void
}

export function createAutosaveController<T>(opts: AutosaveOptions<T>): AutosaveController<T> {
  const delayMs = opts.delayMs ?? 800
  const maxWaitMs = opts.maxWaitMs ?? 5000
  const retryMs = opts.retryMs?.length ? opts.retryMs : [1000, 3000, 10_000, 30_000]
  const keyOf = opts.keyOf ?? (() => '')
  const now = opts.now ?? Date.now
  const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))

  /** Newest unsaved doc per key, oldest key first. */
  const pending = new Map<string, T>()
  let pendingSince = 0
  let timer: unknown
  let inFlight: Promise<void> | null = null
  let failures = 0
  let disposed = false
  let status: SaveStatus = { state: 'idle' }

  const setStatus = (s: SaveStatus) => {
    status = s
    opts.onStatus?.(s)
  }
  const clear = () => {
    if (timer !== undefined) clearTimer(timer)
    timer = undefined
  }
  const arm = (ms: number) => {
    clear()
    timer = setTimer(() => {
      timer = undefined
      void run()
    }, ms)
  }

  /** Saves the newest pending doc; loops until nothing is pending or a save fails. */
  async function run(): Promise<void> {
    if (inFlight) return inFlight
    if (pending.size === 0) return
    inFlight = (async () => {
      while (pending.size > 0 && !disposed) {
        const [key, doc] = pending.entries().next().value as [string, T]
        pending.delete(key)
        setStatus({ ...status, state: 'saving' })
        try {
          await opts.save(doc)
          failures = 0
          opts.onSaved?.(doc)
          setStatus({ state: pending.size === 0 ? 'saved' : 'pending', lastSavedAt: now() })
        } catch (e) {
          // Keep the newest version: a change made during the failed save wins.
          if (!pending.has(key)) {
            pending.set(key, doc)
            pendingSince = now()
          }
          const wait = retryMs[Math.min(failures, retryMs.length - 1)]!
          failures++
          setStatus({ ...status, state: 'error', error: (e as Error)?.message ?? String(e) })
          if (!disposed) arm(wait)
          return
        }
      }
    })().finally(() => {
      inFlight = null
    })
    return inFlight
  }

  return {
    schedule(doc) {
      if (disposed) return
      const key = keyOf(doc)
      const otherKey = [...pending.keys()].some((k) => k !== key)
      if (pending.size === 0) pendingSince = now()
      pending.set(key, doc)
      if (otherKey) {
        // Another project is waiting: save everything now.
        void run()
        return
      }
      if (status.state !== 'error') setStatus({ ...status, state: 'pending' })
      if (status.state === 'error' && timer !== undefined) return // retry already armed
      const waited = now() - pendingSince
      arm(Math.max(0, Math.min(delayMs, maxWaitMs - waited)))
    },
    async flush() {
      clear()
      // Wait for a save already running, then save whatever is still pending.
      if (inFlight) await inFlight
      if (pending.size > 0) await run()
      if (pending.size > 0 && status.state === 'error') {
        throw new Error(status.error ?? 'Save failed')
      }
    },
    cancel() {
      clear()
      pending.clear()
      if (status.state === 'pending' || status.state === 'error')
        setStatus({ state: 'idle', lastSavedAt: status.lastSavedAt })
    },
    status: () => status,
    dispose() {
      disposed = true
      clear()
    },
  }
}

/** Save status for the UI (e.g. "Saving…" / "Saved" / "Couldn't save" in the top bar). */
export const useSaveStatus = create<SaveStatus>()(() => ({ state: 'idle' }))
