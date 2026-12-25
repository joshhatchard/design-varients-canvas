import type { AppEvent, AppEventOf, AppEventType } from '@shared/types/events'
import { useEffect, useRef } from 'react'

type Listener = (e: AppEvent) => void
const listeners = new Set<Listener>()

/** Fire a one-off UI intent (focus a screen, open settings...). State lives in the stores. */
export function emit(event: AppEvent): void {
  listeners.forEach((l) => l(event))
}

export function on<T extends AppEventType>(type: T, cb: (e: AppEventOf<T>) => void): () => void {
  const l: Listener = (e) => {
    if (e.type === type) cb(e as AppEventOf<T>)
  }
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useAppEvent<T extends AppEventType>(type: T, cb: (e: AppEventOf<T>) => void): void {
  const ref = useRef(cb)
  useEffect(() => {
    ref.current = cb
  })
  useEffect(() => on(type, (e) => ref.current(e)), [type])
}
