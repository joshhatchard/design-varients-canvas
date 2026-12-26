import { Sparkles } from 'lucide-react'
import { ChatPanel } from '../features/chat/ChatPanel'

/** The right panel: the agent chat, nothing else. */
export function RightPanel() {
  return (
    <div className="flex h-full flex-col" data-testid="agent-panel">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-4">
        <Sparkles className="h-3.5 w-3.5 text-ai" strokeWidth={1.75} />
        <span className="dv-eyebrow text-ui font-medium text-ink-2">Agent</span>
      </div>
      <div className="min-h-0 flex-1">
        <ChatPanel />
      </div>
    </div>
  )
}
