import { Hand, Maximize, MousePointer2, Sparkles } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../lib/utils'
import { emit } from '../lib/event-bus'
import { useUI, type Tool } from '../state/ui-store'

/**
 * Bottom tool pill (Figma UI3 style), centred over the canvas.
 * Spec: height 44, radius full, 8px from the bottom.
 */
/** Horizontal centre of the canvas area not covered by floating panels. */
export const CENTER =
  'calc(var(--dv-safe-left, 0px) + (100% - var(--dv-safe-left, 0px) - var(--dv-safe-right, 0px)) / 2)'

export function ToolPill() {
  const tool = useUI((s) => s.tool)
  const setTool = useUI((s) => s.setTool)
  const tools: { id: Tool; icon: LucideIcon; label: string }[] = [
    { id: 'move', icon: MousePointer2, label: 'Move (V)' },
    { id: 'hand', icon: Hand, label: 'Hand (H)' },
  ]
  return (
    <div
      data-testid="tool-pill"
      style={{ left: CENTER }}
      className="pointer-events-auto absolute bottom-2 z-20 flex h-11 -translate-x-1/2 items-center gap-0.5 rounded-full bg-panel px-1.5 shadow-[var(--shadow-panel)]"
    >
      {tools.map((t) => (
        <PillButton key={t.id} label={t.label} active={tool === t.id} onClick={() => setTool(t.id)}>
          <t.icon className="h-4 w-4" strokeWidth={1.5} />
        </PillButton>
      ))}
      <div className="mx-1 h-5 w-px bg-line" />
      <PillButton
        label="New screen with AI"
        onClick={() => {
          useUI.getState().setRightPanel('chat')
          emit({ type: 'chat/focus-input', prefill: 'Add a ' })
        }}
      >
        <Sparkles className="h-4 w-4 text-ai" strokeWidth={1.5} />
      </PillButton>
      <PillButton
        label="Zoom to fit (Shift+1)"
        onClick={() => emit({ type: 'canvas/zoom-to-fit' })}
      >
        <Maximize className="h-4 w-4" strokeWidth={1.5} />
      </PillButton>
    </div>
  )
}

function PillButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150',
        active ? 'bg-brand text-brand-ink' : 'text-ink-2 hover:bg-panel-hover hover:text-ink',
      )}
    >
      {children}
    </button>
  )
}
