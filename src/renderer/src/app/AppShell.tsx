import { useEffect, type ReactNode } from 'react'
import { ConnectEngine } from '../features/home/ConnectEngine'
import { createBlankProject } from '../features/home/open-project'
import { resolveShortcutWithOverrides } from '../features/settings/shortcuts'
import { useSettings } from '../state/settings-store'
import { useUI } from '../state/ui-store'
import { ResizeHandle } from './ResizeHandle'
import { Sidebar } from './Sidebar'

/**
 * The window layout on every screen: the app sidebar on the left (collapsible,
 * resizable) and the screen's own content (home or the project editor) beside
 * it. The sidebar stays put as you move between home and projects.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const open = useUI((s) => s.leftPanelOpen)
  const width = useUI((s) => s.leftPanelWidth)
  const setPanelWidth = useUI((s) => s.setPanelWidth)
  useHomeSidebarShortcut()

  return (
    <div className="flex h-full bg-app text-ink">
      {open && (
        <>
          <aside className="shrink-0 border-r border-line" style={{ width }}>
            <Sidebar />
          </aside>
          <ResizeHandle
            side="left"
            width={width}
            onResize={(w) => setPanelWidth('left', w)}
            min={232}
            max={400}
          />
        </>
      )}
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      <ConnectEngine onContinue={() => void createBlankProject()} />
    </div>
  )
}

/** ⌘\ shows or hides the sidebar on home too (in a project the canvas shortcuts handle it). */
function useHomeSidebarShortcut() {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const ui = useUI.getState()
      if (ui.route.name === 'project' || ui.settings.open) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      const action = resolveShortcutWithOverrides(e, useSettings.getState().settings.shortcuts)
      if (action?.type !== 'toggle-left-panel') return
      e.preventDefault()
      ui.toggleLeftPanel()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
}
