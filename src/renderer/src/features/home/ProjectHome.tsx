import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Clock,
  LayoutTemplate,
  Layers3,
  Palette,
  Plus,
  Search,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import type { Project, ProjectId, ProjectSummary } from '@shared/types'
import { Button, IconButton } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/dialog'
import { EmptyState } from '../../components/ui/empty-state'
import { Input } from '../../components/ui/input'
import { Select } from '../../components/ui/select'
import { emit } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { getBridge } from '../../platform'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useSettings } from '../../state/settings-store'
import { DesignSystemCard } from './DesignSystemCard'
import { useHomeDetails } from './home-store'
import {
  duplicateProjectById,
  filterProjects,
  projectFromDesignSystem,
  renameProject,
  type SortKey,
} from './project-actions'
import { Onboarding } from './Onboarding'
import { ProjectCard } from './ProjectCard'
import { TemplateCard } from './TemplateCard'
import { createProjectFromTemplate, TEMPLATES, type ProjectTemplate } from './templates'

type Section = 'recents' | 'templates' | 'systems'

const SECTIONS: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: 'recents', label: 'Recents', icon: Clock },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'systems', label: 'Design systems', icon: Palette },
]

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(248px,1fr))] gap-4'

/** Project home: recents with generated thumbnails, templates and design systems. */
export function ProjectHome() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [section, setSection] = useState<Section>('recents')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('edited')
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null)
  const details = useHomeDetails((s) => s.details)
  const showOnboarding = useSettings((s) => s.loaded && !s.settings.onboardingCompleted)
  const ensure = useHomeDetails((s) => s.ensure)

  const refresh = useCallback(async () => {
    const rows = await getBridge().projects.list()
    setProjects(rows)
    void ensure(rows)
  }, [ensure])
  useEffect(() => {
    let alive = true
    void getBridge()
      .projects.list()
      .then((rows) => {
        if (!alive) return
        setProjects(rows)
        void ensure(rows)
      })
    return () => {
      alive = false
    }
  }, [ensure])

  const openProject = async (p: Project | ProjectId) => {
    const project = typeof p === 'string' ? await getBridge().projects.load(p) : p
    if (!project) {
      emit({ type: 'toast', level: 'error', message: "That project couldn't be opened." })
      void refresh()
      return
    }
    useProject.getState().load(project)
    useUI.getState().goProject()
  }

  /** Making a project from home counts as being past first-run setup. */
  const markOnboarded = () => {
    if (!useSettings.getState().settings.onboardingCompleted)
      void useSettings.getState().update({ onboardingCompleted: true })
  }

  const createBlank = async () => {
    markOnboarded()
    const p = useProject.getState().newProject('Untitled')
    await getBridge().projects.save(p)
    useUI.getState().goProject()
    useUI.getState().setInterviewOpen(true)
  }

  const startFromTemplate = async (t: ProjectTemplate) => {
    if (t.runInterview) return createBlank()
    markOnboarded()
    const p = createProjectFromTemplate(t)
    await getBridge().projects.save(p)
    await openProject(p)
  }

  const rename = async (id: ProjectId, name: string) => {
    if (await renameProject(getBridge(), id, name)) void refresh()
  }
  const duplicate = async (id: ProjectId) => {
    const copy = await duplicateProjectById(getBridge(), id)
    if (copy) {
      emit({ type: 'toast', level: 'success', message: `Made “${copy.name}”.` })
      void refresh()
    }
  }
  const confirmDelete = async () => {
    const p = pendingDelete
    setPendingDelete(null)
    if (!p) return
    await getBridge().projects.delete(p.id)
    useHomeDetails.getState().forget(p.id)
    emit({ type: 'toast', level: 'info', message: `Deleted “${p.name}”.` })
    void refresh()
  }

  const visible = useMemo(
    () => filterProjects(projects ?? [], query, sort),
    [projects, query, sort],
  )
  const systems = useMemo(
    () =>
      (projects ?? [])
        .map((s) => ({ summary: s, project: details[s.id]?.project }))
        .filter((r): r is { summary: ProjectSummary; project: Project } => !!r.project),
    [projects, details],
  )
  const hasProjects = (projects?.length ?? 0) > 0

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="drag-region flex h-10 shrink-0 items-center justify-between border-b border-line bg-panel pr-2 pl-20">
        <div className="flex items-center gap-2 text-ui-lg font-semibold">
          <span className="flex h-5 w-5 items-center justify-center rounded-[5px] bg-brand text-brand-ink">
            <Layers3 className="h-3 w-3" />
          </span>
          Variant
        </div>
        <IconButton
          label="Settings"
          shortcut="mod+,"
          className="no-drag"
          onClick={() => useUI.getState().openSettings()}
        >
          <Settings className="h-4 w-4" />
        </IconButton>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Home sections"
          className="flex w-[240px] shrink-0 flex-col gap-0.5 border-r border-line bg-panel p-2"
        >
          <Button
            variant="primary"
            className="mb-2 w-full"
            onClick={() => void createBlank()}
            data-testid="new-project"
          >
            <Plus className="h-4 w-4" /> New project
          </Button>
          {SECTIONS.map((s) => {
            const Icon = s.icon
            const selected = section === s.id
            return (
              <button
                key={s.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => setSection(s.id)}
                className={cn(
                  'flex h-8 items-center gap-2 rounded-[6px] px-2 text-left text-ui-lg transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                  selected ? 'bg-panel-2 font-medium text-ink' : 'text-ink-2 hover:text-ink',
                )}
              >
                <Icon className={cn('h-4 w-4', selected ? 'text-ink' : 'text-ink-3')} />
                {s.label}
                {s.id === 'recents' && hasProjects && (
                  <span className="ml-auto text-ui text-ink-3">{projects!.length}</span>
                )}
              </button>
            )
          })}
        </nav>

        <main className="min-w-0 flex-1 overflow-auto">
          <div className="mx-auto max-w-[1280px] px-8 py-8">
            {section === 'recents' && (
              <>
                <div className="mb-6 flex items-center gap-3">
                  <h1 className="flex-1 text-[20px] leading-7 font-semibold tracking-[-0.01em]">
                    Recent projects
                  </h1>
                  {hasProjects && (
                    <>
                      <div className="w-64">
                        <Input
                          aria-label="Search projects"
                          placeholder="Search projects"
                          leading={<Search />}
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                      </div>
                      <Select<SortKey>
                        aria-label="Sort projects"
                        value={sort}
                        onValueChange={setSort}
                        options={[
                          { value: 'edited', label: 'Last edited' },
                          { value: 'name', label: 'Name' },
                        ]}
                      />
                    </>
                  )}
                </div>

                {showOnboarding && <Onboarding onStart={(t) => void startFromTemplate(t)} />}

                <section
                  aria-labelledby="start-heading"
                  className={cn('mb-10', showOnboarding && 'hidden')}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 id="start-heading" className="text-ui-lg font-medium text-ink-2">
                      Start from a template
                    </h2>
                    <Button variant="link" size="sm" onClick={() => setSection('templates')}>
                      See all
                    </Button>
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
                    {TEMPLATES.slice(0, 5).map((t) => (
                      <TemplateCard
                        key={t.id}
                        template={t}
                        compact
                        onUse={() => void startFromTemplate(t)}
                      />
                    ))}
                  </div>
                </section>

                {projects === null ? null : !hasProjects ? (
                  <EmptyState
                    icon={<Layers3 />}
                    title="No projects yet"
                    description="Start blank and set up your design system with a short interview, or pick a template above."
                    actions={
                      <Button variant="primary" onClick={() => void createBlank()}>
                        <Plus className="h-4 w-4" /> New project
                      </Button>
                    }
                  />
                ) : visible.length === 0 ? (
                  <EmptyState
                    icon={<Search />}
                    title={`No projects match “${query}”`}
                    actions={<Button onClick={() => setQuery('')}>Clear search</Button>}
                  />
                ) : (
                  <div className={GRID}>
                    {visible.map((p) => (
                      <ProjectCard
                        key={p.id}
                        summary={p}
                        project={details[p.id]?.project}
                        onOpen={() => void openProject(p.id)}
                        onRename={(name) => void rename(p.id, name)}
                        onDuplicate={() => void duplicate(p.id)}
                        onDelete={() => setPendingDelete(p)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {section === 'templates' && (
              <>
                <h1 className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">
                  Templates
                </h1>
                <p className="mt-1 mb-6 text-ui-lg text-ink-2">
                  Each template comes with its own design system, so you can ask for new pages and
                  variants straight away.
                </p>
                <div className={GRID}>
                  {TEMPLATES.map((t) => (
                    <TemplateCard key={t.id} template={t} onUse={() => void startFromTemplate(t)} />
                  ))}
                </div>
              </>
            )}

            {section === 'systems' && (
              <>
                <h1 className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">
                  Design systems
                </h1>
                <p className="mt-1 mb-6 text-ui-lg text-ink-2">
                  The system behind each project. Use one to start a new project with the same look.
                </p>
                {systems.length === 0 ? (
                  <EmptyState
                    icon={<Palette />}
                    title="No design systems yet"
                    description="Every project gets one. Start a project and it shows up here."
                  />
                ) : (
                  <div className={GRID}>
                    {systems.map(({ summary, project }) => (
                      <DesignSystemCard
                        key={summary.id}
                        system={project.designSystem}
                        projectName={summary.name}
                        onOpen={() => {
                          void openProject(project).then(() => useUI.getState().openDesignSystem())
                        }}
                        onStartProject={() => {
                          const p = projectFromDesignSystem(
                            project.designSystem,
                            `${project.designSystem.brief.productName || summary.name} project`,
                          )
                          void getBridge()
                            .projects.save(p)
                            .then(() => openProject(p))
                        }}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete “${pendingDelete?.name ?? ''}”?`}
        description="The project and its screens are removed from your projects."
        confirmLabel="Delete"
        danger
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
