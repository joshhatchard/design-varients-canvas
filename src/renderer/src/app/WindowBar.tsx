import type { ReactNode } from 'react'
import { PanelLeftOpen } from 'lucide-react'
import { IconButton } from '../components/ui/button'
import { cn } from '../lib/utils'
import { getBridge } from '../platform'
import { useUI } from '../state/ui-store'

/** Height of the window's top row (sidebar header and window bar line up; Windows overlay is 40px). */
export const BAR_HEIGHT = 'h-[calc(40px/var(--dv-zoom,1))]'
/**
 * Room for the macOS traffic lights. The lights don't scale with page zoom, so
 * this divides by it (App keeps --dv-zoom up to date).
 */
export const MAC_LIGHTS_PAD = 'pl-[calc(88px/var(--dv-zoom,1))]'

/**
 * The slim top row of the main area, on home and in a project: a drag region
 * for the window, room for the macOS traffic lights when the sidebar is hidden
 * and for the Windows/Linux title-bar controls drawn over the right edge.
 * Shows the "Show sidebar" button while the sidebar is collapsed.
 */
export function WindowBar({ children, className }: { children?: ReactNode; className?: string }) {
  const sidebarOpen = useUI((s) => s.leftPanelOpen)
  const { os, platform } = getBridge()
  const mac = os === 'mac'
  // Windows/Linux desktop: native window controls are drawn over the right of the bar (titleBarOverlay).
  const overlayControls = platform === 'desktop' && !mac
  return (
    <div
      data-testid="window-bar"
      className={cn(
        'drag-region relative flex shrink-0 items-center gap-2 border-b border-line',
        BAR_HEIGHT,
        !sidebarOpen && mac ? MAC_LIGHTS_PAD : 'pl-3',
        overlayControls ? 'pr-[148px]' : 'pr-4',
        className,
      )}
    >
      {!sidebarOpen && (
        <IconButton
          label="Show sidebar"
          shortcut="mod+\"
          className="no-drag"
          onClick={() => useUI.getState().toggleLeftPanel()}
        >
          <PanelLeftOpen className="h-4 w-4" />
        </IconButton>
      )}
      {children}
    </div>
  )
}
