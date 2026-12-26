import type { Project, ProjectId } from '@shared/types'
import { emit } from '../../lib/event-bus'
import { getBridge } from '../../platform'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'

/**
 * Open a project on the canvas, from home or from another project (the
 * project switcher). Unsaved changes to the open project are saved first.
 * Returns false when it couldn't be opened.
 */
export async function openProject(p: Project | ProjectId): Promise<boolean> {
  const { project: current, dirty } = useProject.getState()
  const id = typeof p === 'string' ? p : p.id
  if (current && dirty && current.id !== id) await getBridge().projects.save(current)
  const project = typeof p === 'string' ? await getBridge().projects.load(p) : p
  if (!project) {
    emit({ type: 'toast', level: 'error', message: "That project couldn't be opened." })
    return false
  }
  if (current?.id !== project.id) useProject.getState().load(project)
  useUI.getState().goProject()
  return true
}
