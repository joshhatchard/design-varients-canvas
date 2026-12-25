import { cn } from '../lib/utils'
import { useUI, type RightPanel as Panel } from '../state/ui-store'
import { ChatPanel } from '../features/chat/ChatPanel'
import { DesignSystemPanel } from '../features/design-system/DesignSystemPanel'
import { InspectPanel } from '../features/variants/InspectPanel'

const TABS: { id: Panel; label: string }[] = [
  { id: 'chat', label: 'AI' },
  { id: 'design', label: 'Design system' },
  { id: 'inspect', label: 'Inspect' },
]

export function RightPanel() {
  const panel = useUI((s) => s.rightPanel)
  const setPanel = useUI((s) => s.setRightPanel)
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 items-center gap-1 border-b border-line px-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setPanel(t.id)}
            className={cn(
              'rounded px-2 py-1 text-ui font-medium',
              panel === t.id ? 'text-ink' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        {panel === 'chat' && <ChatPanel />}
        {panel === 'design' && <DesignSystemPanel />}
        {panel === 'inspect' && <InspectPanel />}
      </div>
    </div>
  )
}
