import { MousePointer2, Play } from 'lucide-react'
import type { ScreenId } from '@shared/types'
import { cn } from '../../lib/utils'
import { useCanvas } from '../canvas/canvas-store'
import { useFlowEditing } from './flow-mode'

/**
 * Play / Edit for a microflow, beside its name. Play: clicks run the
 * interaction. Edit: clicks select elements, like any screen. Sized in canvas
 * space and divided by `zoom`, like the device toggle it replaces.
 */
export function FlowModeToggle({ screenId, zoom = 1 }: { screenId: ScreenId; zoom?: number }) {
  const editing = useFlowEditing(screenId)
  const setEditing = useCanvas((s) => s.setFlowEditing)
  const s = (px: number) => px / Math.max(zoom, 0.01)
  const options = [
    { edit: false, label: 'Play', title: 'Play: clicks run the interaction', Icon: Play },
    { edit: true, label: 'Edit', title: 'Edit: clicks select elements', Icon: MousePointer2 },
  ]
  return (
    <div
      role="radiogroup"
      aria-label="Microflow mode"
      data-testid={`flow-mode-${screenId}`}
      className="inline-flex items-center rounded-md bg-panel"
      style={{ padding: s(2), gap: s(2) }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {options.map(({ edit, label, title, Icon }) => {
        const active = editing === edit
        return (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={title}
            onClick={() => !active && setEditing(screenId, edit)}
            className={cn(
              'inline-flex items-center justify-center rounded-sm',
              active ? 'bg-panel-hover text-ink' : 'text-ink-3 hover:text-ink',
            )}
            style={{ height: s(18), padding: `0 ${s(6)}px`, gap: s(4), fontSize: s(11) }}
          >
            <Icon style={{ width: s(11), height: s(11) }} strokeWidth={1.75} />
            {label}
          </button>
        )
      })}
    </div>
  )
}

/** The small "Flow" badge after a microflow's name on the canvas. */
export function FlowBadge({ zoom = 1, className }: { zoom?: number; className?: string }) {
  const s = (px: number) => px / Math.max(zoom, 0.01)
  return (
    <span
      data-testid="flow-badge"
      className={cn(
        'inline-flex shrink-0 items-center rounded-xs bg-ai-subtle font-medium text-ai',
        className,
      )}
      style={{ fontSize: s(10), lineHeight: `${s(14)}px`, padding: `0 ${s(4)}px` }}
    >
      Flow
    </span>
  )
}
