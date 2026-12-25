import { Canvas } from '../features/canvas/Canvas'
import { VariantsLayer } from '../features/variants/VariantsLayer'
import { useUI } from '../state/ui-store'
import { LayersPanel } from './LayersPanel'
import { ResizeHandle } from './ResizeHandle'
import { RightPanel } from './RightPanel'
import { TopBar } from './TopBar'
import { ToolPill } from './ToolPill'

/** The project editor: top bar, layers | canvas | AI/design/inspect. Side panels resize. */
export function Workspace() {
  const leftOpen = useUI((s) => s.leftPanelOpen)
  const leftWidth = useUI((s) => s.leftPanelWidth)
  const rightWidth = useUI((s) => s.rightPanelWidth)
  const setPanelWidth = useUI((s) => s.setPanelWidth)
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        {leftOpen && (
          <>
            <aside className="shrink-0 border-r border-line bg-panel" style={{ width: leftWidth }}>
              <LayersPanel />
            </aside>
            <ResizeHandle
              side="left"
              width={leftWidth}
              onResize={(w) => setPanelWidth('left', w)}
              min={180}
              max={420}
            />
          </>
        )}
        <main className="relative min-w-0 flex-1">
          <Canvas />
          <VariantsLayer />
          <ToolPill />
        </main>
        <ResizeHandle
          side="right"
          width={rightWidth}
          onResize={(w) => setPanelWidth('right', w)}
          min={280}
          max={560}
        />
        <aside className="shrink-0 border-l border-line bg-panel" style={{ width: rightWidth }}>
          <RightPanel />
        </aside>
      </div>
    </div>
  )
}
