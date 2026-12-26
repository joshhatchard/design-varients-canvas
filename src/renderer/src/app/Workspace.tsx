import type { CSSProperties, ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Canvas } from '../features/canvas/Canvas'
import { VariantsLayer } from '../features/variants/VariantsLayer'
import { MicroflowPicker } from '../features/microflows/MicroflowPicker'
import { cn } from '../lib/utils'
import { useUIStyle } from './ui-style'
import { useProject } from '../state/project-store'
import { useSettings } from '../state/settings-store'
import { useUI } from '../state/ui-store'
import { ResizeHandle } from './ResizeHandle'
import { RightPanel } from './RightPanel'
import { SaveIndicator } from './SaveIndicator'
import { ToolPill } from './ToolPill'
import { WindowBar } from './WindowBar'

/** Gap between floating panels and the window edges (Figma UI3). */
const INSET = 8

/**
 * The project editor, beside the app sidebar: a slim window bar (save state,
 * Export), then the canvas with the agent chat on the right.
 *
 * Floating (default, Settings → Appearance "Dock panels" off): the canvas fills
 * the area and the agent panel floats over it with an 8px inset. Docked: it
 * sits beside the canvas. Either way the canvas container exposes
 * `--dv-safe-left` / `--dv-safe-right` (px covered by panels) so canvas
 * overlays (tool pill, variant tray, minimap, zoom menu) can stay visible and
 * centre on the visible canvas.
 */
export function Workspace() {
  const sidebarOpen = useUI((s) => s.leftPanelOpen)
  const rightWidth = useUI((s) => s.rightPanelWidth)
  const setPanelWidth = useUI((s) => s.setPanelWidth)
  const name = useProject((s) => s.project?.name ?? '')
  // The Linear style docks panels to the window edges, like Linear's sidebar.
  const style = useUIStyle()
  const docked = useSettings((s) => s.settings.ui?.dockPanels ?? false) || style === 'linear'

  const pageBg = useProject((s) => s.project?.designSystem.tokens.colors.background)
  const safe = {
    // Frames paint the page's own background behind their iframes, so a sub-pixel
    // gap at fractional zoom shows the page colour, not a white seam.
    '--dv-page-bg': pageBg || 'white',
    '--dv-safe-left': '0px',
    '--dv-safe-right': docked ? '0px' : `${rightWidth + INSET * 2}px`,
  } as CSSProperties

  return (
    <div className="flex h-full min-w-0 flex-col">
      <WindowBar className="bg-panel">
        {/* The sidebar shows the project name; with it hidden, keep it in view here. */}
        <span className="min-w-0 flex-1 truncate text-ui-md font-medium text-ink">
          {sidebarOpen ? '' : name}
        </span>
        <div className="no-drag flex items-center gap-3">
          <SaveIndicator />
          <Button variant="primary" size="sm" onClick={() => useUI.getState().setExportOpen(true)}>
            <Download className="h-3.5 w-3.5" /> Export
          </Button>
        </div>
      </WindowBar>
      <div className={cn('relative min-h-0 flex-1', docked && 'flex')}>
        <main
          className={cn('min-w-0', docked ? 'relative flex-1' : 'absolute inset-0')}
          style={safe}
          data-testid="canvas-area"
        >
          <Canvas />
          <VariantsLayer />
          <ToolPill />
          <MicroflowPicker />
        </main>
        <Panel
          width={rightWidth}
          docked={docked}
          onResize={(w) => setPanelWidth('right', w)}
          min={280}
          max={560}
        >
          <RightPanel />
        </Panel>
      </div>
    </div>
  )
}

/** The agent panel on the right: docked beside the canvas or floating over it. */
function Panel({
  width,
  docked,
  onResize,
  min,
  max,
  children,
}: {
  width: number
  docked: boolean
  onResize: (w: number) => void
  min: number
  max: number
  children: ReactNode
}) {
  const handle = <ResizeHandle side="right" width={width} onResize={onResize} min={min} max={max} />
  if (docked) {
    return (
      <>
        {handle}
        <aside className="shrink-0 border-l border-line bg-panel" style={{ width }}>
          {children}
        </aside>
      </>
    )
  }
  return (
    <aside
      className="absolute z-30 flex overflow-hidden rounded-lg bg-panel shadow-[var(--shadow-panel)]"
      style={{ top: INSET, bottom: INSET, width, right: INSET }}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <div className="absolute inset-y-0 left-0 flex">{handle}</div>
    </aside>
  )
}
