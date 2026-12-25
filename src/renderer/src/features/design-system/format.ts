/** "just now", "5m ago", "3h ago", "2d ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

/** Gap between floating panels and the window edge (matches app/Workspace.tsx). */
const PANEL_INSET = 8

/**
 * How far the editor stays from the window's right edge so the chat panel
 * shows beside it: the panel plus its border when docked, the panel plus an
 * inset on both sides when panels float. The panel's fallback host covers
 * the full width.
 */
export function editorRightInset(args: {
  inPanel: boolean
  docked: boolean
  rightWidth: number
}): number {
  if (args.inPanel) return 0
  return args.docked ? args.rightWidth + 1 : args.rightWidth + PANEL_INSET * 2
}
