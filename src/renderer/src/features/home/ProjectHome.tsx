import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Folder,
  Info,
  Keyboard,
  LayoutTemplate,
  Layers3,
  Palette,
  Plus,
  Search,
  Settings,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import type { Project, ProjectId, ProjectSummary } from '@shared/types'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/dialog'
import { EmptyState } from '../../components/ui/empty-state'
import { Kbd } from '../../components/ui/kbd'
import { Menu } from '../../components/ui/menu'
import { Select } from '../../components/ui/select'
import { emit } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { getBridge } from '../../platform'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI, type HomeSection } from '../../state/ui-store'
import { openProject as openOnCanvas } from './open-project'
import { openShortcutCheatSheet } from '../settings/cheat-sheet-store'
import { Composer } from './Composer'
import { ConnectEngine } from './ConnectEngine'
import { groupDesignSystems } from './design-systems'
import { DesignSystemCard } from './DesignSystemCard'
import { EngineStatusCard } from './EngineStatusCard'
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

type Section = HomeSection

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-4'
const EMPTY: ProjectSummary[] = []

/**
 * Project home (Figma 1.1 Home, 1.2 First launch): sidebar with sections and
 * engine status, a greeting with a prompt box, recent projects and design
 * systems; plus All projects, Design systems and Templates pages.
 */
export function ProjectHome() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const section = useUI((s) => s.homeSection)
  const setSection = useUI((s) => s.setHomeSection)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('edited')
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null)
  const [trashCount, setTrashCount] = useState(0)
  const search = useRef<HTMLInputElement>(null)
  const details = useHomeDetails((s) => s.details)
  const ensure = useHomeDetails((s) => s.ensure)

  const refreshTrashCount = useCallback(() => {
    void getBridge()
      .projects.listTrash()
      .then((t) => setTrashCount(t.length))
      .catch(() => {})
  }, [])
  const refresh = useCallback(async () => {
    const rows = await getBridge().projects.list()
    setProjects(rows)
    void ensure(rows)
    refreshTrashCount()
  }, [ensure, refreshTrashCount])
  useEffect(() => {
    let alive = true
    void getBridge()
      .projects.list()
      .then((rows) => {
        if (!alive) return
        setProjects(rows)
        void ensure(rows)
      })
    refreshTrashCount()
    return () => {
      alive = false
    }
  }, [ensure, refreshTrashCount])

  /** Making a project from home counts as being past first-run setup. */
  const markOnboarded = () => {
    if (!useSettings.getState().settings.onboardingCompleted)
      void useSettings.getState().update({ onboardingCompleted: true })
  }

  const openProject = async (p: Project | ProjectId) => {
    if (!(await openOnCanvas(p))) void refresh()
  }

  const createBlank = async (name = 'Untitled') => {
    markOnboarded()
    const p = useProject.getState().newProject(name)
    await getBridge().projects.save(p)
    useUI.getState().goProject()
    useUI.getState().setInterviewOpen(true)
  }

  /** Prompt box: a new project, with the prompt waiting in the chat after the interview. */
  const startFromPrompt = async (prompt: string) => {
    await createBlank(projectNameFromPrompt(prompt))
    // The chat panel mounts with the workspace; hand it the prompt once it's there.
    setTimeout(() => emit({ type: 'chat/focus-input', prefill: prompt }), 120)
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
        void createBlank()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
    // createBlank only reads stores.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rows = projects ?? EMPTY
  const visible = useMemo(() => filterProjects(rows, query, sort), [rows, query, sort])
  const loaded = useMemo(
    () => rows.map((s) => details[s.id]?.project).filter((p): p is Project => !!p),
    [rows, details],
  )
  const systems = useMemo(() => groupDesignSystems(loaded), [loaded])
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
        onOpen={() => {
          // Opened from home, so closing the editor comes back here, not to the canvas.
          void openProject(g.projects[0]!).then(() =>
            useUI.getState().openDesignSystem(undefined, 'home'),
          )
        }}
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

  const nav: { id: Section; label: string; icon: LucideIcon; count?: number }[] = [
    { id: 'recents', label: 'Recents', icon: Clock },
    { id: 'all', label: 'All projects', icon: Folder, count: rows.length || undefined },
    { id: 'systems', label: 'Design systems', icon: Palette, count: systems.length || undefined },
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    { id: 'trash', label: 'Trash', icon: Trash2, count: trashCount || undefined },
  ]

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="drag-region relative flex h-10 shrink-0 items-center justify-between border-b border-line bg-app pr-3 pl-20">
        <Menu
          trigger={(p) => (
            <button
              {...p}
              type="button"
              className="no-drag flex h-7 items-center gap-2 rounded-[6px] px-1.5 text-ui-lg font-medium text-ink hover:bg-panel-2"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-[5px] bg-brand text-brand-ink">
                <Layers3 className="h-3 w-3" />
              </span>
              Variant
              <ChevronDown className="h-3 w-3 text-ink-3" />
            </button>
          )}
          items={[
            {
              label: 'New project',
              icon: <Plus />,
              shortcut: 'mod+n',
              onSelect: () => void createBlank(),
            },
            'separator',
            {
              label: 'Settings',
              icon: <Settings />,
              shortcut: 'mod+,',
              onSelect: () => useUI.getState().openSettings(),
            },
            {
              label: 'Keyboard shortcuts',
              icon: <Keyboard />,
              shortcut: 'shift+/',
              onSelect: openShortcutCheatSheet,
            },
            {
              label: 'About Variant',
              icon: <Info />,
              onSelect: () => useUI.getState().openSettings('about'),
            },
          ]}
        />
        <div className="no-drag absolute left-1/2 w-[300px] -translate-x-1/2">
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
        <span />
      </header>

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Home sections"
          className="flex w-[240px] shrink-0 flex-col border-r border-line bg-app p-3"
        >
          <Button
            variant="primary"
            className="mb-3 w-full"
            onClick={() => void createBlank()}
            data-testid="new-project"
          >
            <Plus className="h-4 w-4" /> New project
          </Button>
          <div className="space-y-0.5">
            {nav.map((s) => {
              const Icon = s.icon
              const selected = section === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => setSection(s.id)}
                  className={cn(
                    'flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-ui-lg transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                    selected
                      ? 'bg-panel-hover font-medium text-ink'
                      : 'text-ink-2 hover:bg-panel-2 hover:text-ink',
                  )}
                >
                  <Icon className={cn('h-4 w-4', selected ? 'text-ink' : 'text-ink-3')} />
                  <span className="flex-1">{s.label}</span>
                  {s.count !== undefined && <span className="text-ui text-ink-3">{s.count}</span>}
                </button>
              )
            })}
          </div>
          {hasProjects && (
            <div className="mt-5 min-h-0 overflow-y-auto" data-testid="sidebar-projects">
              <div className="dv-eyebrow mb-1 px-2 text-ui font-medium text-ink-3">Projects</div>
              <div className="space-y-0.5">
                {[...rows]
                  .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                  .slice(0, 8)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void openProject(p.id)}
                      className="flex h-7 w-full items-center gap-2 rounded-[6px] px-2 text-left text-ui-md text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                      <span className="truncate">{p.name}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
          <div className="mt-auto pt-3">
            <EngineStatusCard />
          </div>
        </nav>

        <main className="min-w-0 flex-1 overflow-auto">
          <div className="mx-auto max-w-[1040px] px-8 py-10">
            {section === 'recents' &&
              (projects === null ? null : !hasProjects ? (
                <FirstLaunch onNewProject={() => void createBlank()} />
              ) : (
                <>
                  <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em]">
                    {greeting(new Date().getHours())}
                  </h1>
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
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void createBlank('New system')}
                          >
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
                      <Button variant="primary" onClick={() => void createBlank()}>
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
              <>
                <PageTitle
                  title="Design systems"
                  description="The system behind each project. Start a new project from one to keep the same look."
                />
                {systems.length === 0 ? (
                  <EmptyState
                    icon={<Palette />}
                    title="No design systems yet"
                    description="Every project gets one. Start a project and it shows up here."
                  />
                ) : (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
                    {systemCards(systems)}
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <ConnectEngine onContinue={() => void createBlank()} />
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
