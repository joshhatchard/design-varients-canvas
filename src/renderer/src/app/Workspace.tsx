import type { CSSProperties, ReactNode } from 'react'
import { Canvas } from '../features/canvas/Canvas'
import { VariantsLayer } from '../features/variants/VariantsLayer'
import { cn } from '../lib/utils'
import { useUIStyle } from './ui-style'
import { useSettings } from '../state/settings-store'
import { useUI } from '../state/ui-store'
import { LayersPanel } from './LayersPanel'
import { ResizeHandle } from './ResizeHandle'
import { RightPanel } from './RightPanel'
import { TopBar } from './TopBar'
import { ToolPill } from './ToolPill'

/** Gap between floating panels and the window edges (Figma UI3). */
const INSET = 8

/**
 * The project editor: top bar, then layers | canvas | AI/design/inspect.
 *
 * Floating (default, Settings → Appearance "Dock panels" off): the canvas fills
 * the window and the panels float over it with an 8px inset. Docked: panels sit
 * beside the canvas. Either way the canvas container exposes
 * `--dv-safe-left` / `--dv-safe-right` (px covered by panels) so canvas
 * overlays (tool pill, variant tray, minimap, zoom menu) can stay visible and
 * centre on the visible canvas.
 */
export function Workspace() {
  const leftOpen = useUI((s) => s.leftPanelOpen)
  const leftWidth = useUI((s) => s.leftPanelWidth)
  const rightWidth = useUI((s) => s.rightPanelWidth)
  const setPanelWidth = useUI((s) => s.setPanelWidth)
  // The Linear style docks panels to the window edges, like Linear's sidebar.
  const style = useUIStyle()
  const docked = useSettings((s) => s.settings.ui?.dockPanels ?? false) || style === 'linear'

  const left = leftOpen ? (
    <Panel
      side="left"
      width={leftWidth}
      docked={docked}
      onResize={(w) => setPanelWidth('left', w)}
      min={180}
      max={420}
    >
      <LayersPanel />
    </Panel>
  ) : null
  const right = (
    <Panel
      side="right"
      width={rightWidth}
      docked={docked}
      onResize={(w) => setPanelWidth('right', w)}
      min={280}
      max={560}
    >
      <RightPanel />
    </Panel>
  )

  const safe = {
    '--dv-safe-left': docked || !leftOpen ? '0px' : `${leftWidth + INSET * 2}px`,
    '--dv-safe-right': docked ? '0px' : `${rightWidth + INSET * 2}px`,
  } as CSSProperties

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className={cn('relative min-h-0 flex-1', docked && 'flex')}>
        {left}
        <main
          className={cn('min-w-0', docked ? 'relative flex-1' : 'absolute inset-0')}
          style={safe}
          data-testid="canvas-area"
        >
          <Canvas />
          <VariantsLayer />
          <ToolPill />
        </main>
        {right}
      </div>
    </div>
  )
}

function Panel({
  side,
  width,
  docked,
  onResize,
  min,
  max,
  children,
}: {
  side: 'left' | 'right'
  width: number
  docked: boolean
  onResize: (w: number) => void
  min: number
  max: number
  children: ReactNode
}) {
  const handle = <ResizeHandle side={side} width={width} onResize={onResize} min={min} max={max} />
  if (docked) {
    return (
      <>
        {side === 'right' && handle}
        <aside
          className={cn(
            'shrink-0 bg-panel',
            side === 'left' ? 'border-r border-line' : 'border-l border-line',
          )}
          style={{ width }}
        >
          {children}
        </aside>
        {side === 'left' && handle}
      </>
    )
  }
  return (
    <aside
      className="absolute z-30 flex overflow-hidden rounded-lg bg-panel shadow-[var(--shadow-panel)]"
      style={{ top: INSET, bottom: INSET, width, [side]: INSET }}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <div className={cn('absolute inset-y-0 flex', side === 'left' ? 'right-0' : 'left-0')}>
        {handle}
      </div>
    </aside>
  )
}
