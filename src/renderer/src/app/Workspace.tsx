import { Canvas } from '../features/canvas/Canvas'
import { useUI } from '../state/ui-store'
import { LayersPanel } from './LayersPanel'
import { RightPanel } from './RightPanel'
import { TopBar } from './TopBar'

/** The project editor: top bar, layers | canvas | AI/design/inspect. */
export function Workspace() {
  const leftOpen = useUI((s) => s.leftPanelOpen)
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        {leftOpen && (
          <aside className="w-60 shrink-0 border-r border-line bg-panel">
            <LayersPanel />
          </aside>
        )}
        <main className="min-w-0 flex-1">
          <Canvas />
        </main>
        <aside className="w-80 shrink-0 border-l border-line bg-panel">
          <RightPanel />
        </aside>
      </div>
    </div>
  )
}
