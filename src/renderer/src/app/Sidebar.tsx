import { useEffect, useMemo, useState } from 'react'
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
  PanelLeftClose,
  Palette,
  Plus,
  Settings,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import type { ProjectId } from '@shared/types'
import { Button, IconButton } from '../components/ui/button'
import { Menu } from '../components/ui/menu'
import { EngineStatusCard } from '../features/home/EngineStatusCard'
import { createBlankProject, openProject } from '../features/home/open-project'
import { openShortcutCheatSheet } from '../features/settings/cheat-sheet-store'
import { cn } from '../lib/utils'
import { getBridge } from '../platform'
import { useProject } from '../state/project-store'
import { useUI, type HomeSection } from '../state/ui-store'
import { LayersPanel } from './LayersPanel'
import { byRecent, useDesignSystemGroups, useProjectRows, useProjectsList } from './projects-list'
import { BAR_HEIGHT, MAC_LIGHTS_PAD } from './WindowBar'

/** Accessible name of the app sidebar (e2e specs find it by this). */
export const SIDEBAR_LABEL = 'Sidebar'

/** How many recent projects the sidebar lists (All projects has the rest). */
const RECENT_LIMIT = 8

const rowClass =
  'flex h-8 w-full items-center gap-2.5 rounded-[6px] px-2 text-left text-ui-lg transition-colors focus-visible:outline-2 focus-visible:outline-brand'

/**
 * The app sidebar, the same on home and in a project (like Figma's): the app
 * menu, the home sections, recent projects (the open one expanded with its
 * pages and layers) and the engine status. Clicking a section from inside a
 * project goes home to it; clicking a project opens it.
 */
export function Sidebar() {
  const route = useUI((s) => s.route.name)
  const section = useUI((s) => s.homeSection)
  const currentId = useProject((s) => s.project?.id)
  const currentName = useProject((s) => s.project?.name ?? '')
  const rows = useProjectRows()
  const trashCount = useProjectsList((s) => s.trashCount)
  const refresh = useProjectsList((s) => s.refresh)
  const systems = useDesignSystemGroups()
  const inProject = route === 'project' && !!currentId
  const { os } = getBridge()

  // Names and order change as you work: reload when a project opens or you go home.
  useEffect(() => void refresh(), [refresh, currentId, route])

  const recent = useMemo(() => {
    const list: { id: ProjectId; name: string }[] = byRecent(rows).slice(0, RECENT_LIMIT)
    if (inProject && currentId && !list.some((p) => p.id === currentId))
      list.unshift({ id: currentId, name: currentName })
    return list
  }, [rows, inProject, currentId, currentName])

  const nav: { id: HomeSection; label: string; icon: LucideIcon; count?: number }[] = [
    { id: 'recents', label: 'Recents', icon: Clock },
    { id: 'all', label: 'All projects', icon: Folder, count: rows.length || undefined },
    { id: 'systems', label: 'Design systems', icon: Palette, count: systems.length || undefined },
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    { id: 'trash', label: 'Trash', icon: Trash2, count: trashCount || undefined },
  ]

  return (
    <nav aria-label={SIDEBAR_LABEL} className="flex h-full min-h-0 flex-col bg-panel">
      <div
        className={cn(
          'drag-region flex shrink-0 items-center gap-1 border-b border-line pr-2',
          BAR_HEIGHT,
          os === 'mac' ? MAC_LIGHTS_PAD : 'pl-3',
        )}
      >
        <AppMenu />
        <span className="flex-1" />
        <IconButton
          label="Hide sidebar"
          shortcut="mod+\"
          size="sm"
          className="no-drag"
          onClick={() => useUI.getState().toggleLeftPanel()}
        >
          <PanelLeftClose className="h-4 w-4" />
        </IconButton>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-4 pb-3">
        {/* Inside a project its own pages come first; New project is a quiet row. */}
        <Button
          variant={inProject ? 'ghost' : 'primary'}
          size={inProject ? 'sm' : undefined}
          className={cn('mb-4 w-full', inProject && 'justify-start text-ink-2')}
          onClick={() => void createBlankProject()}
          data-testid="new-project"
        >
          <Plus className="h-4 w-4" /> New project
        </Button>

        <div className="space-y-0.5">
          {nav.map((s) => {
            const Icon = s.icon
            const selected = route === 'home' && section === s.id
            return (
              <button
                key={s.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => useUI.getState().openHomeSection(s.id)}
                className={cn(
                  rowClass,
                  selected
                    ? 'bg-panel-hover font-medium text-ink'
                    : 'text-ink-2 hover:bg-panel-2 hover:text-ink',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', selected ? 'text-ink' : 'text-ink-3')} />
                <span className="flex-1 truncate">{s.label}</span>
                {s.count !== undefined && <span className="text-ui text-ink-3">{s.count}</span>}
              </button>
            )
          })}
        </div>

        {recent.length > 0 && (
          <div className="mt-6" data-testid="sidebar-projects">
            <div className="dv-eyebrow mb-1 px-2 text-ui font-medium text-ink-3">Projects</div>
            <div className="space-y-0.5">
              {recent.map((p) =>
                inProject && p.id === currentId ? (
                  <OpenProject key={p.id} />
                ) : (
                  <button
                    key={p.id}
                    type="button"
                    data-testid="sidebar-project"
                    onClick={() => void openProject(p.id).then((ok) => ok || void refresh())}
                    className={cn(
                      rowClass,
                      'text-ui-md text-ink-2 hover:bg-panel-2 hover:text-ink',
                    )}
                  >
                    <FileText className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} />
                    <span className="truncate">{p.name}</span>
                  </button>
                ),
              )}
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 px-3 pt-2 pb-3">
        <EngineStatusCard />
      </div>
    </nav>
  )
}

function AppMenu() {
  return (
    <Menu
      trigger={(p) => (
        <button
          {...p}
          type="button"
          className="no-drag flex h-7 min-w-0 items-center gap-2 rounded-[6px] px-1.5 text-ui-lg font-medium text-ink hover:bg-panel-2"
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-brand text-brand-ink">
            <Layers3 className="h-3 w-3" />
          </span>
          <span className="truncate">Variant</span>
          <ChevronDown className="h-3 w-3 shrink-0 text-ink-3" />
        </button>
      )}
      items={[
        {
          label: 'New project',
          icon: <Plus />,
          shortcut: 'mod+n',
          onSelect: () => void createBlankProject(),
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
  )
}

/** The project you're in: its name (click to rename), then its pages and layers. */
function OpenProject() {
  const name = useProject((s) => s.project?.name ?? '')
  const rename = useProject((s) => s.rename)
  const [expanded, setExpanded] = useState(true)
  const Chevron = expanded ? ChevronDown : ChevronRight
  return (
    <div data-testid="sidebar-project" data-current="true">
      <div
        aria-current="page"
        className="flex h-8 items-center gap-1 rounded-[6px] bg-panel-hover pr-1 pl-1"
      >
        <button
          type="button"
          aria-label={expanded ? 'Collapse project' : 'Expand project'}
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-ink-3 hover:text-ink"
        >
          <Chevron className="h-3.5 w-3.5" />
        </button>
        <input
          aria-label="Project name"
          value={name}
          onChange={(e) => rename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
          }}
          className="h-7 min-w-0 flex-1 rounded-sm bg-transparent px-1 text-ui-md font-medium text-ink focus:bg-panel-2 focus:outline-none"
        />
      </div>
      {expanded && (
        <div className="mt-1 mb-2 ml-3 border-l border-line pl-2">
          <LayersPanel />
        </div>
      )}
    </div>
  )
}
