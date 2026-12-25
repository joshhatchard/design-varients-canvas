import { useEffect, useRef } from 'react'
import type { ChatMessage } from '@shared/types'
import { Sparkles } from 'lucide-react'
import { Chip } from '../../components/ui/badge'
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
          <div className="mt-10 px-2 text-center text-ui-lg text-ink-2">
            <div className="mx-auto mb-3 flex h-8 w-8 items-center justify-center rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              Describe a page to start, or select something on the canvas and ask for variants.
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {STARTERS.map((s) => (
                <Chip key={s} tone="ai" type="button" onClick={() => void sendChatMessage(s)}>
                  {s}
                </Chip>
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
