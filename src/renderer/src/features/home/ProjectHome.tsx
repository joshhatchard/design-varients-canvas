import { useEffect, useState } from 'react'
import { Plus, Settings, Trash2 } from 'lucide-react'
import type { ProjectSummary } from '@shared/types'
import { Button } from '../../components/ui/button'
import { getBridge } from '../../platform'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'

/**
 * Project home: recent projects grid, new project.
 * TODO(home workstream): templates / presets, search, rename, duplicate,
 * thumbnails, "import design system from URL", onboarding for first run.
 */
export function ProjectHome() {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const newProject = useProject((s) => s.newProject)
  const load = useProject((s) => s.load)
  const goProject = useUI((s) => s.goProject)
  const openSettings = useUI((s) => s.openSettings)
  const setInterviewOpen = useUI((s) => s.setInterviewOpen)

  const refresh = () => void getBridge().projects.list().then(setProjects)
  useEffect(refresh, [])

  const create = async () => {
    const p = newProject('Untitled')
    await getBridge().projects.save(p)
    goProject()
    setInterviewOpen(true)
  }
  const open = async (id: ProjectSummary['id']) => {
    const p = await getBridge().projects.load(id)
    if (p) {
      load(p)
      goProject()
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="drag-region flex h-10 items-center justify-between border-b border-line bg-panel pl-20 pr-3">
        <div className="text-ui-lg font-semibold">Variant</div>
        <Button
          variant="ghost"
          size="icon"
          className="no-drag"
          onClick={() => openSettings()}
          aria-label="Settings"
        >
          <Settings className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-auto p-8">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-xl font-semibold">Projects</h1>
          <Button variant="primary" size="lg" onClick={create} data-testid="new-project">
            <Plus className="h-4 w-4" /> New project
          </Button>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
          {projects.map((p) => (
            <div
              key={p.id}
              className="group cursor-pointer overflow-hidden rounded-lg border border-line bg-panel hover:border-brand"
              onClick={() => open(p.id)}
            >
              <div className="aspect-video bg-panel-2">
                {p.thumbnail && (
                  <img src={p.thumbnail} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="flex items-center justify-between p-3">
                <div>
                  <div className="text-ui-lg font-medium">{p.name}</div>
                  <div className="text-ui text-ink-3">
                    {p.screenCount} screens · {new Date(p.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="opacity-0 group-hover:opacity-100"
                  aria-label="Delete project"
                  onClick={async (e) => {
                    e.stopPropagation()
                    if (confirm(`Delete "${p.name}"?`)) {
                      await getBridge().projects.delete(p.id)
                      refresh()
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
        {projects.length === 0 && (
          <div className="mt-16 text-center text-ui-lg text-ink-3">
            No projects yet. Start one to set up your design system.
          </div>
        )}
      </div>
    </div>
  )
}
