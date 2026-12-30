import {
  Circle,
  Frame,
  Hand,
  Maximize,
  Monitor,
  MousePointer2,
  MessageSquare,
  MousePointerClick,
  Smartphone,
  Sparkles,
  Square,
  StickyNote,
  Tablet,
  Type,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DEVICE_SIZES } from '@shared/types'
import { cn } from '../lib/utils'
import { emit } from '../lib/event-bus'
import { useUI, type Tool } from '../state/ui-store'
import { useCanvas } from '../features/canvas/canvas-store'
import { createPresetFrame } from '../features/canvas/edit-actions'
import { NewDesignSystemMenu } from '../features/canvas/DesignSystemCards'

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
    { id: 'frame', icon: Frame, label: 'Frame (F)' },
    { id: 'rect', icon: Square, label: 'Rectangle (R)' },
    { id: 'ellipse', icon: Circle, label: 'Ellipse (O)' },
    { id: 'text', icon: Type, label: 'Text (T)' },
    { id: 'sticky', icon: StickyNote, label: 'Sticky note (S)' },
    { id: 'comment', icon: MessageSquare, label: 'Comment (C)' },
  ]
  return (
    <div
      data-testid="tool-pill"
      style={{ left: CENTER }}
      className="pointer-events-auto absolute bottom-2 z-20 flex h-11 -translate-x-1/2 items-center gap-0.5 rounded-full bg-panel px-1.5 shadow-[var(--shadow-panel)]"
    >
      {tool === 'frame' && <FramePresets />}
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
      <NewDesignSystemMenu />
      <PillButton
        label="Zoom to fit (Shift+1)"
        onClick={() => emit({ type: 'canvas/zoom-to-fit' })}
      >
        <Maximize className="h-4 w-4" strokeWidth={1.5} />
      </PillButton>
    </div>
  )
}

const PRESETS = [
  { id: 'desktop', label: 'Desktop', icon: Monitor },
  { id: 'tablet', label: 'Tablet', icon: Tablet },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
] as const

/**
 * While the frame tool is on: drag on the canvas for any size, click for the
 * highlighted preset, or pick a preset here to drop a frame of that size
 * beside the others. "Microflow" opens the template picker for a small
 * live-interaction frame (features/microflows).
 */
function FramePresets() {
  const preset = useCanvas((s) => s.framePreset)
  return (
    <div
      data-testid="frame-presets"
      className="absolute bottom-full left-1/2 mb-2 flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap rounded-full bg-panel p-1 shadow-[var(--shadow-panel)]"
    >
      <span className="px-2 text-ui text-ink-3">Drag to draw, or</span>
      {PRESETS.map((p) => {
        const size = DEVICE_SIZES[p.id]
        return (
          <button
            key={p.id}
            type="button"
            title={`${p.label} frame, ${size.width} × ${size.height}`}
            onClick={() => createPresetFrame(p.id)}
            className={cn(
              'flex h-7 items-center gap-1.5 rounded-full px-2.5 text-ui-md transition-colors',
              preset === p.id
                ? 'bg-panel-hover text-ink'
                : 'text-ink-2 hover:bg-panel-hover hover:text-ink',
            )}
          >
            <p.icon className="h-3.5 w-3.5" strokeWidth={1.5} />
            {p.label}
          </button>
        )
      })}
      <div className="mx-1 h-4 w-px bg-line" />
      <button
        type="button"
        data-testid="frame-preset-microflow"
        title="Microflow: a small frame with one live interaction, 480 × 360"
        onClick={() => useCanvas.getState().setFlowPicker(true)}
        className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-ui-md text-ink-2 transition-colors hover:bg-panel-hover hover:text-ink"
      >
        <MousePointerClick className="h-3.5 w-3.5" strokeWidth={1.5} />
        Microflow
      </button>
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
