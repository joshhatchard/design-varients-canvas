import { Palette, Plus } from 'lucide-react'
import type { DesignSystem, Project } from '@shared/types'
import { Button } from '../../../components/ui/button'
import { EmptyState } from '../../../components/ui/empty-state'
import { emit } from '../../../lib/event-bus'
import { getBridge } from '../../../platform'
import { systemLabel, type SystemGroup } from '../../home/design-systems'
import { projectFromDesignSystem } from '../../home/project-actions'
import { useDesignSystemLibrary } from '../library'
import { FineTune } from './FineTune'
import { usePicker } from './picker-store'
import { SystemCard } from './SystemCard'
import { SystemPicker } from './SystemPicker'

/**
 * Home → Design systems. Saved systems as live preview cards and a "New
 * design system" button; the picker (3 options) and the fine-tune view open
 * in place, and closing either comes back here.
 */
export function DesignSystemsSection({
  systems,
  onChanged,
  onOpenProject,
}: {
  systems: readonly SystemGroup[]
  /** A system was saved: reload home's projects. */
  onChanged(): void
  /** Open a project on the canvas. */
  onOpenProject(p: Project): void
}) {
  const view = usePicker((s) => s.view)
  const library = useDesignSystemLibrary()

  if (view === 'pick') return <SystemPicker />
  if (view === 'tune') return <FineTune onSaved={onChanged} onStartProject={onOpenProject} />

  const startProject = (system: DesignSystem, name = systemLabel(system)) => {
    const p = projectFromDesignSystem(system, `${name} project`)
    void getBridge()
      .projects.save(p)
      .then(() => onOpenProject(p))
      .catch(() => emit({ type: 'toast', level: 'error', message: "Couldn't start the project." }))
  }

  return (
    <>
      <div className="mb-8 flex items-start justify-between gap-6">
        <div>
          <h1 className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">Design systems</h1>
          <p className="mt-1 text-ui-lg text-ink-2">
            The look behind your projects. Pick one of three, fine-tune it, use it everywhere.
          </p>
        </div>
        <Button
          variant="primary"
          size="lg"
          onClick={() => usePicker.getState().startNew()}
          data-testid="new-design-system"
        >
          <Plus className="h-4 w-4" /> New design system
        </Button>
      </div>
      {library.length > 0 && (
        <section aria-label="Library" className="mb-8">
          <h2 className="mb-3 text-ui-lg font-medium text-ink">Library</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6">
            {library.map((system) => (
              <SystemCard
                key={system.id}
                system={system}
                onOpen={() => usePicker.getState().openSaved(system)}
                onStartProject={() => startProject(system)}
              />
            ))}
          </div>
        </section>
      )}
      {systems.length === 0 && library.length === 0 && (
        <EmptyState
          icon={<Palette />}
          title="No design systems yet"
          description="Describe a feel and get three to choose from, each shown on a real screen."
          actions={
            <Button variant="primary" onClick={() => usePicker.getState().startNew()}>
              <Plus className="h-4 w-4" /> New design system
            </Button>
          }
        />
      )}
      {systems.length > 0 && (
        <section aria-label="Project design systems">
          {library.length > 0 && (
            <h2 className="mb-3 text-ui-lg font-medium text-ink">Project design systems</h2>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6">
            {systems.map((g) => (
              <SystemCard
                key={g.system.id}
                system={g.system}
                projectCount={g.projects.length}
                onOpen={() =>
                  usePicker.getState().openExisting({
                    name: systemLabel(g.system),
                    tokens: g.system.tokens,
                    projectIds: g.projects.map((p) => p.id),
                    brief: g.system.brief,
                    guidelines: g.system.guidelines,
                  })
                }
                onStartProject={() =>
                  startProject(g.system, g.system.brief.productName || systemLabel(g.system))
                }
              />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
