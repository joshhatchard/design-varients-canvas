import { ChevronLeft, Download, Settings } from 'lucide-react'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'
import { getBridge } from '../platform'
import { useProject } from '../state/project-store'
import { useUI } from '../state/ui-store'
import { SaveIndicator } from './SaveIndicator'

export function TopBar() {
  const name = useProject((s) => s.project?.name ?? '')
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
        aria-label="Projects"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <div className="flex flex-1 items-center gap-1.5 pl-1 text-ui-md text-ink-3">
        <span className="no-drag">Variant</span>
        <span>/</span>
        <input
          className="no-drag w-56 rounded-sm bg-transparent px-1.5 py-1 text-ui-md font-medium text-ink hover:bg-panel-2 focus:bg-panel-2 focus:outline-none"
          value={name}
          onChange={(e) => rename(e.target.value)}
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
