import { useEffect } from 'react'
import type { Project } from '@shared/types'
import { currentVariant, useProject } from '../../state/project-store'
import { renderScreenThumbnail } from './run-export'

/**
 * Keeps `Project.thumbnail` (the picture on the home card) up to date: a
 * small PNG of the first finished screen, re-rendered a few seconds after
 * that screen's design or the tokens change. Autosave then stores it with
 * the project. Writing the thumbnail is not an undo step.
 */

/** What the thumbnail depends on; a new value means it's stale. */
export function thumbnailKey(project: Project | null): string | null {
  if (!project) return null
  const screen = project.screens.find((s) => currentVariant(s)?.status === 'ready')
  const v = currentVariant(screen)
  if (!screen || !v?.html) return null
  return [
    project.id,
    screen.id,
    v.id,
    v.html.length,
    screen.frame.width,
    screen.frame.height,
    JSON.stringify(project.designSystem.tokens).length,
    project.designSystem.updatedAt,
  ].join('|')
}

export interface ThumbnailWatcherOptions {
  delayMs?: number
  render?: (p: Project) => Promise<string | null>
}

/** Store-level watcher (testable without React). Returns a stop function. */
export function watchThumbnails(opts: ThumbnailWatcherOptions = {}): () => void {
  const delayMs = opts.delayMs ?? 4000
  const render = opts.render ?? ((p: Project) => renderScreenThumbnail(p))
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastKey: string | null = null
  let running = false

  const run = async () => {
    const project = useProject.getState().project
    const key = thumbnailKey(project)
    if (!project || !key || key === lastKey || running) return
    running = true
    try {
      const url = await render(project)
      // Skip if the user moved to another project meanwhile.
      if (!url || useProject.getState().project?.id !== project.id) return
      lastKey = key
      useProject.setState((s) => {
        if (s.project) s.project.thumbnail = url
      })
    } finally {
      running = false
      // Changed again while rendering: render once more.
      if (thumbnailKey(useProject.getState().project) !== lastKey) schedule()
    }
  }
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(() => void run(), delayMs)
  }

  const unsub = useProject.subscribe((state, prev) => {
    const key = thumbnailKey(state.project)
    // A project opened with a thumbnail is taken as up to date until it changes.
    if (state.project?.id !== prev.project?.id) lastKey = state.project?.thumbnail ? key : null
    if (key && key !== lastKey) schedule()
  })
  return () => {
    clearTimeout(timer)
    unsub()
  }
}

/** React wrapper: mount once (the export dialog does). */
export function useThumbnails(): void {
  useEffect(() => watchThumbnails(), [])
}
