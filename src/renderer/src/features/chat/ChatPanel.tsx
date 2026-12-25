import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Sparkles } from 'lucide-react'
import { describeElement } from '@shared/html/element-ids'
import { Button } from '../../components/ui/button'
import { Textarea } from '../../components/ui/input'
import { cn } from '../../lib/utils'
import { useAppEvent } from '../../lib/event-bus'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { sendChat } from '../../state/generation'

/**
 * The AI chat panel (right side). Shows the conversation, a context chip for the
 * current selection, and the composer.
 * TODO(chat workstream): interview question chips (ChatMessage.questions),
 * image attachments, slash commands (/variants /page /system), markdown, stop button.
 */
export function ChatPanel() {
  const messages = useProject((s) => s.project?.chat ?? [])
  const sel = useUI((s) => s.selectedElement)
  const screenIds = useUI((s) => s.selectedScreenIds)
  const screens = useProject((s) => s.project?.screens ?? [])
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useAppEvent('chat/focus-input', (e) => {
    if (e.prefill) setText(e.prefill)
    inputRef.current?.focus()
  })
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages.length])

  const selScreen = screens.find((s) => s.id === (sel?.screenId ?? screenIds[0]))
  const chip = sel
    ? describeElement(currentVariant(selScreen)?.html ?? '', sel.elementId)
    : selScreen
      ? selScreen.name
      : null

  const submit = () => {
    const t = text.trim()
    if (!t) return
    setText('')
    void sendChat(t)
  }

  return (
    <div className="flex h-full flex-col">
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="mt-8 text-center text-ui-md text-ink-3">
            <Sparkles className="mx-auto mb-2 h-5 w-5" />
            Describe a screen to start, or select something on the canvas and ask for variants.
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              'max-w-[90%] whitespace-pre-wrap rounded-lg px-2.5 py-1.5 text-ui-md leading-relaxed',
              m.role === 'user' ? 'ml-auto bg-brand text-white' : 'bg-panel-2 text-ink',
              m.status === 'error' && 'text-danger',
            )}
          >
            {m.content}
          </div>
        ))}
      </div>
      <div className="border-t border-line p-2">
        {chip && (
          <div className="mb-1.5 inline-flex max-w-full items-center gap-1 truncate rounded bg-panel-2 px-1.5 py-0.5 text-ui text-ink-2">
            {sel ? 'Element' : 'Screen'}: {chip}
          </div>
        )}
        <div className="relative">
          <Textarea
            ref={inputRef}
            data-testid="chat-input"
            rows={3}
            value={text}
            placeholder={
              sel ? 'Ask for options for this element…' : 'Ask for a screen, a change, or variants…'
            }
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                submit()
              }
            }}
            className="pr-9"
          />
          <Button
            size="icon"
            variant="primary"
            className="absolute bottom-1.5 right-1.5 h-6 w-6"
            onClick={submit}
            aria-label="Send"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
