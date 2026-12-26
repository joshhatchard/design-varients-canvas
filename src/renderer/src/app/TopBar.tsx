import { useEffect, useState } from 'react'
import { Check, ChevronDown, Download, FileText, Home, LayoutGrid, Settings } from 'lucide-react'
import type { ProjectSummary } from '@shared/types'
import { Menu } from '../components/ui/menu'
import { openProject } from '../features/home/open-project'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'
import { getBridge } from '../platform'
import { useProject } from '../state/project-store'
import { useUI } from '../state/ui-store'
import { SaveIndicator } from './SaveIndicator'

export function TopBar() {
  const name = useProject((s) => s.project?.name ?? '')
  const currentId = useProject((s) => s.project?.id)
  const recent = useRecentProjects(currentId)
  const rename = useProject((s) => s.rename)
  const { goHome, openSettings, setExportOpen } = useUI.getState()
  const { os, platform } = getBridge()
  const mac = os === 'mac'
  // Windows/Linux desktop: native window controls are drawn over the right of the bar (titleBarOverlay).
  const overlayControls = platform === 'desktop' && !mac
  return (
    <div
      className={cn(
        'drag-region flex h-10 items-center gap-1 border-b border-line bg-panel',
        mac ? 'pl-20' : 'pl-2',
        overlayControls ? 'pr-[148px]' : 'pr-2',
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        className="no-drag"
        onClick={goHome}
        aria-label="Home"
        title="Home"
      >
        <Home className="h-4 w-4" />
      </Button>
      <div className="flex flex-1 items-center gap-1 pl-1 text-ui-md text-ink-3">
        <button
          type="button"
          className="no-drag rounded-sm px-1.5 py-1 hover:bg-panel-2 hover:text-ink"
          onClick={goHome}
        >
          Variant
        </button>
        <span>/</span>
        <input
          className="no-drag w-56 rounded-sm bg-transparent px-1.5 py-1 text-ui-md font-medium text-ink hover:bg-panel-2 focus:bg-panel-2 focus:outline-none"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <Menu
          trigger={(p) => (
            <button
              {...p}
              type="button"
              aria-label="Switch project"
              title="Switch project"
              className="no-drag -ml-1 flex h-6 w-6 items-center justify-center rounded-sm text-ink-3 hover:bg-panel-2 hover:text-ink"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          )}
          items={[
            ...recent.map((p) => ({
              label: p.name,
              icon: p.id === currentId ? <Check /> : <FileText />,
              onSelect: () => void openProject(p.id),
            })),
            ...(recent.length ? (['separator'] as const) : []),
            { label: 'All projects', icon: <LayoutGrid />, onSelect: goHome },
          ]}
        />
        <SaveIndicator />
      </div>
      <div className="no-drag flex items-center gap-1">
        <Button variant="ghost" size="icon" title="Settings" onClick={() => openSettings()}>
          <Settings className="h-3.5 w-3.5" />
        </Button>
        <Button variant="primary" size="md" onClick={() => setExportOpen(true)}>
          <Download className="h-3.5 w-3.5" /> Export
        </Button>
      </div>
    </div>
  )
}

/** The most recently edited projects, for the switcher (refreshed when the open project changes). */
function useRecentProjects(currentId: string | undefined): ProjectSummary[] {
  const [rows, setRows] = useState<ProjectSummary[]>([])
  useEffect(() => {
    let live = true
    void getBridge()
      .projects.list()
      .then((list) => {
        if (live)
          setRows([...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [currentId])
  return rows
}
