import { parseProjectFile } from '@shared/persistence/project-file'
import type { Project } from '@shared/types'
import { emit } from '../../lib/event-bus'
import { getBridge } from '../../platform'

/**
 * Asks for a .variant.json file, imports it as a new project (fresh id, so it
 * never overwrites the one it came from) and saves it. Returns the project,
 * or null if the user cancelled or the file couldn't be read (a toast says why).
 */
export async function importProjectFile(): Promise<Project | null> {
  const bridge = getBridge()
  const file = await bridge.files.openText(['json'])
  if (!file) return null
  try {
    const project = parseProjectFile(file.text)
    await bridge.projects.save(project)
    emit({ type: 'toast', level: 'success', message: `Imported “${project.name}”.` })
    return project
  } catch (e) {
    emit({
      type: 'toast',
      level: 'error',
      message: `Couldn't import ${file.name}: ${(e as Error).message}`,
    })
    return null
  }
}
