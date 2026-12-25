import { useEffect } from 'react'
import type { Project } from '@shared/types'
import { getBridge } from '../platform'
import { createAutosaveController, useSaveStatus } from '../platform/autosave'
import { useProject } from '../state/project-store'
import { useSettings } from '../state/settings-store'

/**
 * Saves the open project whenever it changes (see platform/autosave.ts for the
 * debounce, retry and flush rules). Also flushes when the window is hidden or
 * closed and when the project is closed, so the last edit isn't lost.
 */
export function useAutosave(delayMs = 800): void {
  useEffect(() => {
    const ctl = createAutosaveController<Project>({
      save: (p) => getBridge().projects.save(p),
      keyOf: (p) => p.id,
      delayMs,
      onSaved: (p) => {
        // Only clear dirty if nothing changed while the save was running.
        if (useProject.getState().project === p) useProject.setState({ dirty: false })
      },
      onStatus: (s) => useSaveStatus.setState(s, true),
    })
    const unsub = useProject.subscribe((state, prev) => {
      if (state.project === prev.project) return
      if (!state.project) {
        void ctl.flush().catch(() => undefined)
        return
      }
      if (!useSettings.getState().settings.autosave) return
      ctl.schedule(state.project)
    })
    const flushNow = () => void ctl.flush().catch(() => undefined)
    const onVisibility = () => document.visibilityState === 'hidden' && flushNow()
    window.addEventListener('pagehide', flushNow)
    window.addEventListener('beforeunload', flushNow)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flushNow)
      window.removeEventListener('beforeunload', flushNow)
      document.removeEventListener('visibilitychange', onVisibility)
      unsub()
      flushNow()
      ctl.dispose()
    }
  }, [delayMs])
}
