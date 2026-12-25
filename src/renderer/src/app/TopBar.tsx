import { ChevronLeft, Download, Hand, MousePointer2, Settings, Maximize } from 'lucide-react'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'
import { emit } from '../lib/event-bus'
import { getBridge } from '../platform'
import { useProject } from '../state/project-store'
import { useUI, type Tool } from '../state/ui-store'

export function TopBar() {
  const name = useProject((s) => s.project?.name ?? '')
  const rename = useProject((s) => s.rename)
  const tool = useUI((s) => s.tool)
  const setTool = useUI((s) => s.setTool)
  const { goHome, openSettings, setExportOpen } = useUI.getState()
  const { os, platform } = getBridge()
  const mac = os === 'mac'
  // Windows/Linux desktop: native window controls are drawn over the right of the bar (titleBarOverlay).
  const overlayControls = platform === 'desktop' && !mac
  const tools: { id: Tool; icon: typeof Hand; label: string }[] = [
    { id: 'move', icon: MousePointer2, label: 'Move (V)' },
    { id: 'hand', icon: Hand, label: 'Hand (H)' },
  ]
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
      <div className="no-drag flex items-center gap-0.5">
        {tools.map((t) => (
          <Button
            key={t.id}
            variant={tool === t.id ? 'primary' : 'ghost'}
            size="icon"
            title={t.label}
            onClick={() => setTool(t.id)}
          >
            <t.icon className="h-3.5 w-3.5" />
          </Button>
        ))}
      </div>
      <div className="flex flex-1 justify-center">
        <input
          className="no-drag w-56 rounded bg-transparent px-2 py-1 text-center text-ui-lg hover:bg-panel-2 focus:bg-panel-2 focus:outline-none"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </div>
      <div className="no-drag flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          title="Zoom to fit (Shift+1)"
          onClick={() => emit({ type: 'canvas/zoom-to-fit' })}
        >
          <Maximize className="h-3.5 w-3.5" />
        </Button>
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
