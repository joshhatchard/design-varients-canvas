import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Layers3, Plus, Search } from 'lucide-react'
import type { Project, ProjectId, ProjectSummary } from '@shared/types'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/dialog'
import { EmptyState } from '../../components/ui/empty-state'
import { Kbd } from '../../components/ui/kbd'
import { Select } from '../../components/ui/select'
import { emit } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { getBridge } from '../../platform'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { useDesignSystemGroups, useProjectsList } from '../../app/projects-list'
import { WindowBar } from '../../app/WindowBar'
import { createBlankProject, openProject as openOnCanvas } from './open-project'
import { Composer } from './Composer'
import {
  DesignSystemsSection,
  openDesignSystemOnHome,
  startNewDesignSystem,
} from '../design-system/picker'
import { systemLabel } from './design-systems'
import { DesignSystemCard } from './DesignSystemCard'
import { FirstLaunch } from './FirstLaunch'
import { useHomeDetails } from './home-store'
import {
  duplicateProjectById,
  filterProjects,
  greeting,
  projectFromDesignSystem,
  projectNameFromPrompt,
  renameProject,
  type SortKey,
} from './project-actions'
import { ProjectCard } from './ProjectCard'
import { TemplateCard } from './TemplateCard'
import { TrashSection } from './TrashSection'
import { createProjectFromTemplate, TEMPLATES, type ProjectTemplate } from './templates'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-4'
const EMPTY: ProjectSummary[] = []

/**
 * Project home (Figma 1.1 Home, 1.2 First launch), the main area beside the
 * app sidebar (app/Sidebar.tsx, which holds the sections and engine status):
 * a greeting with a prompt box, recent projects and design systems; plus All
 * projects, Design systems, Templates and Trash pages.
 */
export function ProjectHome() {
  const projects = useProjectsList((s) => s.projects)
  const refreshList = useProjectsList((s) => s.refresh)
  const setTrashCount = useProjectsList((s) => s.setTrashCount)
  const section = useUI((s) => s.homeSection)
  const setSection = useUI((s) => s.setHomeSection)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('edited')
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const details = useHomeDetails((s) => s.details)

  const refresh = useCallback(() => refreshList(), [refreshList])
  useEffect(() => void refresh(), [refresh])

  /** Making a project from home counts as being past first-run setup. */
  const markOnboarded = () => {
    if (!useSettings.getState().settings.onboardingCompleted)
      void useSettings.getState().update({ onboardingCompleted: true })
  }

  const openProject = async (p: Project | ProjectId) => {
    if (!(await openOnCanvas(p))) void refresh()
  }

  /** Prompt box: a new project, with the prompt waiting in the chat after the interview. */
  const startFromPrompt = async (prompt: string) => {
    await createBlankProject(projectNameFromPrompt(prompt))
    // The chat panel mounts with the workspace; hand it the prompt once it's there.
    setTimeout(() => emit({ type: 'chat/focus-input', prefill: prompt }), 120)
  }

  const startFromTemplate = async (t: ProjectTemplate) => {
    if (t.runInterview) return createBlankProject()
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
    emit({ type: 'toast', level: 'info', message: `Moved “${p.name}” to the trash.` })
    void refresh()
  }

  // ⌘K focuses search, ⌘N starts a project (only while home is showing).
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
      if (useUI.getState().settings.open) return
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault()
        search.current?.focus()
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        void createBlankProject()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const rows = projects ?? EMPTY
  const visible = useMemo(() => filterProjects(rows, query, sort), [rows, query, sort])
  const systems = useDesignSystemGroups()
  const hasProjects = rows.length > 0
  const onSearch = (q: string) => {
    setQuery(q)
    if (q && section !== 'all') setSection('all')
  }

  const card = (p: ProjectSummary) => (
    <ProjectCard
      key={p.id}
      summary={p}
      project={details[p.id]?.project}
      onOpen={() => void openProject(p.id)}
      onRename={(name) => void rename(p.id, name)}
      onDuplicate={() => void duplicate(p.id)}
      onDelete={() => setPendingDelete(p)}
    />
  )
  const systemCards = (list: typeof systems) =>
    list.map((g) => (
      <DesignSystemCard
        key={g.system.id}
        system={g.system}
        projectCount={g.projects.length}
        onOpen={() =>
          // Fine-tune on home (Design systems page), not on the canvas.
          openDesignSystemOnHome({
            name: systemLabel(g.system),
            tokens: g.system.tokens,
            projectIds: g.projects.map((p) => p.id),
            brief: g.system.brief,
            guidelines: g.system.guidelines,
          })
        }
        onStartProject={() => {
          const p = projectFromDesignSystem(
            g.system,
            `${g.system.brief.productName || g.projects[0]!.name} project`,
          )
          void getBridge()
            .projects.save(p)
            .then(() => openProject(p))
        }}
      />
    ))

  return (
    <div className="flex h-full min-w-0 flex-col bg-app">
      <WindowBar>
        <div className="no-drag absolute left-1/2 w-[320px] -translate-x-1/2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
            <input
              ref={search}
              aria-label="Search projects"
              placeholder="Search projects"
              value={query}
              onChange={(e) => onSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  onSearch('')
                  e.currentTarget.blur()
                }
              }}
              className="h-7 w-full rounded-[6px] border border-transparent bg-panel-2 pr-12 pl-8 text-ui-md text-ink placeholder:text-ink-3 hover:border-line-strong focus:border-brand focus:outline-none"
            />
            <Kbd
              binding="mod+k"
              className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2"
            />
          </div>
        </div>
      </WindowBar>

      <main className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-[1040px] px-10 py-12">
          {section === 'recents' &&
            (projects === null ? null : !hasProjects ? (
              <FirstLaunch onNewProject={() => void createBlankProject()} />
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em]">
                    {greeting(new Date().getHours())}
                  </h1>
                  <Button
                    variant="primary"
                    onClick={() => void createBlankProject()}
                    data-testid="new-project"
                  >
                    <Plus className="h-4 w-4" /> New project
                  </Button>
                </div>
                <p className="mt-1 mb-5 text-ui-lg text-ink-2">
                  Pick up where you left off, or describe something new.
                </p>
                <Composer onSubmit={(p) => void startFromPrompt(p)} />

                <SectionHeader title="Recent projects" onViewAll={() => setSection('all')} />
                <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
                  {visible.slice(0, 4).map(card)}
                </div>

                {systems.length > 0 && (
                  <>
                    <SectionHeader
                      title="Design systems"
                      action={
                        <Button variant="ghost" size="sm" onClick={() => startNewDesignSystem()}>
                          <Plus className="h-3.5 w-3.5" /> New system
                        </Button>
                      }
                    />
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
                      {systemCards(systems.slice(0, 3))}
                    </div>
                  </>
                )}

                <SectionHeader
                  title="Start from a template"
                  onViewAll={() => setSection('templates')}
                />
                <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
                  {TEMPLATES.slice(1, 5).map((t) => (
                    <TemplateCard
                      key={t.id}
                      template={t}
                      compact
                      onUse={() => void startFromTemplate(t)}
                    />
                  ))}
                </div>
              </>
            ))}

          {section === 'all' && (
            <>
              <div className="mb-6 flex items-center gap-3">
                <PageTitle title="All projects" />
                <Select<SortKey>
                  aria-label="Sort projects"
                  value={sort}
                  onValueChange={setSort}
                  options={[
                    { value: 'edited', label: 'Last edited' },
                    { value: 'name', label: 'Name' },
                  ]}
                />
              </div>
              {!hasProjects ? (
                <EmptyState
                  icon={<Layers3 />}
                  title="No projects yet"
                  description="Start blank and set up your design system with a short interview, or pick a template."
                  actions={
                    <Button variant="primary" onClick={() => void createBlankProject()}>
                      <Plus className="h-4 w-4" /> New project
                    </Button>
                  }
                />
              ) : visible.length === 0 ? (
                <EmptyState
                  icon={<Search />}
                  title={`No projects match “${query}”`}
                  actions={<Button onClick={() => onSearch('')}>Clear search</Button>}
                />
              ) : (
                <div className={GRID}>{visible.map(card)}</div>
              )}
            </>
          )}

          {section === 'templates' && (
            <>
              <PageTitle
                title="Templates"
                description="Each template comes with its own design system, so you can ask for new pages and variants straight away."
              />
              <div className={GRID}>
                {TEMPLATES.map((t) => (
                  <TemplateCard key={t.id} template={t} onUse={() => void startFromTemplate(t)} />
                ))}
              </div>
            </>
          )}

          {section === 'trash' && (
            <TrashSection onChanged={() => void refresh()} onCount={setTrashCount} />
          )}

          {section === 'systems' && (
            <DesignSystemsSection
              systems={systems}
              onChanged={() => void refresh()}
              onOpenProject={(p) => void openProject(p)}
            />
          )}
        </div>
      </main>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete “${pendingDelete?.name ?? ''}”?`}
        description="It moves to the trash, where you can restore it."
        confirmLabel="Move to trash"
        danger
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

function PageTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className={cn('flex-1', description && 'mb-6')}>
      <h1 className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">{title}</h1>
      {description && <p className="mt-1 text-ui-lg text-ink-2">{description}</p>}
    </div>
  )
}

function SectionHeader({
  title,
  onViewAll,
  action,
}: {
  title: string
  onViewAll?(): void
  action?: React.ReactNode
}) {
  return (
    <div className="mt-10 mb-3 flex items-center justify-between">
      <h2 className="text-ui-lg font-medium text-ink">{title}</h2>
      {action ??
        (onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="flex items-center gap-0.5 text-ui-md text-ink-2 hover:text-ink"
          >
            View all <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ))}
    </div>
  )
}
