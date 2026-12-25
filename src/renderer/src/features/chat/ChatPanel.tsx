import { useEffect, useRef } from 'react'
import type { ChatMessage } from '@shared/types'
import { Sparkles } from 'lucide-react'
import { useProject } from '../../state/project-store'
import { Composer } from './Composer'
import { MessageItem } from './MessageItem'
import { sendChatMessage } from './controller'

const NO_MESSAGES: ChatMessage[] = []

const STARTERS = [
  'Add a landing page',
  'Add a pricing page with three plans',
  'Add a sign up screen',
  '/help',
]

/**
 * The AI chat panel (right side): the conversation with streaming replies,
 * progress steps, question chips for the per-page interview, and the composer
 * (image attachments, slash commands, stop).
 */
export function ChatPanel() {
  const messages = useProject((s) => s.project?.chat ?? NO_MESSAGES)
  const listRef = useRef<HTMLDivElement>(null)
  const lastContent = messages[messages.length - 1]?.content

  // Keep the newest message in view while it streams, unless the user scrolled up.
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160
    if (nearBottom) el.scrollTo({ top: el.scrollHeight })
  }, [messages.length, lastContent])

  return (
    <div className="flex h-full flex-col">
      <div
        ref={listRef}
        className="flex-1 space-y-3 overflow-y-auto p-3"
        data-testid="chat-messages"
        aria-live="polite"
      >
        {messages.length === 0 && (
          <div className="mt-8 px-2 text-center text-ui-md text-ink-3">
            <Sparkles className="mx-auto mb-2 h-5 w-5" />
            <div>
              Describe a page to start, or select something on the canvas and ask for variants.
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendChatMessage(s)}
                  className="rounded-full border border-line-strong px-2.5 py-1 text-ui text-ink-2 hover:bg-panel-hover hover:text-ink"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <MessageItem key={m.id} message={m} />
        ))}
      </div>
      <Composer />
    </div>
  )
}
