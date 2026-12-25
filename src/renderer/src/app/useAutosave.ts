import { useEffect } from 'react'
import { getBridge } from '../platform'
import { useProject } from '../state/project-store'
import { useSettings } from '../state/settings-store'

/** Debounced save of the open project whenever it changes. */
export function useAutosave(delayMs = 800): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsub = useProject.subscribe((state, prev) => {
      if (
        !state.project ||
        state.project === prev.project ||
        !useSettings.getState().settings.autosave
      )
        return
      clearTimeout(timer)
      timer = setTimeout(() => {
        const p = useProject.getState().project
        if (p)
          void getBridge()
            .projects.save(p)
            .then(() => useProject.setState({ dirty: false }))
      }, delayMs)
    })
    return () => {
      clearTimeout(timer)
      unsub()
    }
  }, [delayMs])
}
