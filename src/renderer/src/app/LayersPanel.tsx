import { Frame, Plus } from 'lucide-react'
import { cn } from '../lib/utils'
import { emit } from '../lib/event-bus'
import { useProject } from '../state/project-store'
import { useUI } from '../state/ui-store'

/**
 * Left panel: pages/screens list. TODO(canvas workstream): element tree for the
 * selected screen (from data-dv-id nodes), variant history per screen, rename.
 */
export function LayersPanel() {
  const screens = useProject((s) => s.project?.screens ?? [])
  const selected = useUI((s) => s.selectedScreenIds)
  const selectScreens = useUI((s) => s.selectScreens)
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 items-center justify-between border-b border-line px-3">
        <span className="text-ui font-semibold">Screens</span>
        <button
          className="text-ink-3 hover:text-ink"
          title="Add screen"
          onClick={() => emit({ type: 'chat/focus-input', prefill: 'Add a ' })}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {screens.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              selectScreens([s.id])
              emit({ type: 'canvas/focus-screen', screenId: s.id })
            }}
            className={cn(
              'flex w-full items-center gap-2 px-3 py-1 text-left text-ui-md',
              selected.includes(s.id) ? 'bg-brand/20 text-ink' : 'text-ink-2 hover:bg-panel-hover',
            )}
          >
            <Frame className="h-3 w-3 shrink-0" />
            <span className="truncate">{s.name}</span>
            <span className="ml-auto text-ui text-ink-3">
              {s.variants.filter((v) => v.status === 'ready').length}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
