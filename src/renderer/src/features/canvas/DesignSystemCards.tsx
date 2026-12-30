import { useState } from 'react'
import { SwatchBook } from 'lucide-react'
import { PRESETS } from '@shared/design-system/presets'
import type { DesignSystem, DesignSystemId, FrameRect } from '@shared/types'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu'
import { useProject } from '../../state/project-store'
import { openEditor } from '../design-system/editor-store'
import { TokensDialog } from '../design-system/TokensDialog'
import {
  createCanvasDesignSystem,
  designSystemColumnX,
  designSystemRect,
} from './design-system-cards'

const EMPTY: DesignSystem[] = []
const SWATCHES = ['background', 'surface', 'primary', 'secondary', 'accent', 'foreground'] as const

/**
 * The project's design systems, drawn inside the canvas's transformed layer.
 * Opening the current one shows the editor; an alternative shows its tokens.
 */
export function DesignSystemCards() {
  const current = useProject((s) => s.project?.designSystem)
  const others = useProject((s) => s.project?.designSystems ?? EMPTY)
  const x = useProject((s) => designSystemColumnX(s.project))
  const [viewingId, setViewingId] = useState<DesignSystemId | null>(null)
  if (!current) return null
  const viewing = others.find((d) => d.id === viewingId)
  return (
    // The dialog is a portal, but its events still bubble here: keep them off the canvas.
    <div
      onPointerDown={(e) => e.button === 0 && e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <Card
        system={current}
        rect={designSystemRect(0, x)}
        current
        onOpen={() => openEditor('overview')}
      />
      {others.map((d, i) => (
        <Card
          key={d.id}
          system={d}
          rect={designSystemRect(i + 1, x)}
          onOpen={() => setViewingId(d.id)}
        />
      ))}
      {viewing && (
        <TokensDialog
          system={viewing}
          onClose={() => setViewingId(null)}
          onDelete={() => {
            setViewingId(null)
            useProject.getState().removeDesignSystem(viewing.id)
          }}
        />
      )}
    </div>
  )
}

function Card({
  system,
  rect: { x, y, width, height },
  current,
  onOpen,
}: {
  system: DesignSystem
  rect: FrameRect
  current?: boolean
  onOpen: () => void
}) {
  const { colors, typography, radius } = system.tokens
  return (
    <button
      type="button"
      data-testid="design-system-card"
      aria-label={`Open design system ${system.name}`}
      onClick={onOpen}
      className="absolute flex flex-col gap-3 rounded-xl border border-line bg-panel p-4 text-left shadow-[var(--shadow-panel)] hover:border-line-strong"
      style={{ left: x, top: y, width, height }}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="truncate text-ui-lg font-semibold text-ink">{system.name}</span>
        {current && <span className="shrink-0 text-ui text-brand">Current</span>}
      </span>
      <span className="flex w-full flex-1 overflow-hidden rounded-md border border-line">
        {SWATCHES.map((k) => (
          <span key={k} className="flex-1" style={{ background: colors[k] }} />
        ))}
      </span>
      <span className="w-full truncate text-ui text-ink-3">
        {typography.fonts.display.family} / {typography.fonts.sans.family} · radius {radius.md}
      </span>
    </button>
  )
}

/** Tool pill button: start a new look from the current system or a preset. */
export function NewDesignSystemMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        title="New design system"
        aria-label="New design system"
        className="flex h-8 w-8 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-panel-hover hover:text-ink"
      >
        <SwatchBook className="h-4 w-4" strokeWidth={1.5} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top">
        <DropdownMenuItem onSelect={() => createCanvasDesignSystem()}>
          Copy of current
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {PRESETS.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => createCanvasDesignSystem(p.id)}>
            {p.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
