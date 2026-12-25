import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { ArrowUp, ImagePlus, ScanLine, Square, X } from 'lucide-react'
import type { ChatAttachment, Screen } from '@shared/types'
import { describeElement } from '@shared/html/element-ids'
import { Button } from '../../components/ui/button'
import { Textarea } from '../../components/ui/input'
import { emit, useAppEvent } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { getBridge } from '../../platform'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { MAX_ATTACHMENTS, checkDataUrl, fileToAttachment, imageFiles } from './attachments'
import { useChat } from './chat-store'
import { COMMANDS } from './commands'
import { screenshotToScreen, sendChatMessage, stopChat } from './controller'

const NO_SCREENS: Screen[] = []

export function Composer() {
  const sel = useUI((s) => s.selectedElement)
  const screenIds = useUI((s) => s.selectedScreenIds)
  const screens = useProject((s) => s.project?.screens ?? NO_SCREENS)
  const busy = useChat((s) => !!s.turn)
  const interviewing = useChat((s) => !!s.interview)
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<ChatAttachment[]>([])
  const [dragging, setDragging] = useState(false)
  const [menuIndex, setMenuIndex] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useAppEvent('chat/focus-input', (e) => {
    if (e.prefill) setText(e.prefill)
    inputRef.current?.focus()
  })

  const selScreen = screens.find((s) => s.id === (sel?.screenId ?? screenIds[0]))
  const chip = sel
    ? describeElement(currentVariant(selScreen)?.html ?? '', sel.elementId)
    : selScreen
      ? selScreen.name
      : null

  const slash = /^\/(\w*)$/.exec(text)
  const menu = slash ? COMMANDS.filter((c) => c.name.startsWith(slash[1]!.toLowerCase())) : []

  const addAttachments = (next: ChatAttachment[], errors: string[]) => {
    setAttachments((cur) => {
      const room = MAX_ATTACHMENTS - cur.length
      if (next.length > room) errors.push(`Up to ${MAX_ATTACHMENTS} images per message.`)
      return [...cur, ...next.slice(0, Math.max(0, room))]
    })
    errors.forEach((message) => emit({ type: 'toast', level: 'error', message }))
  }

  const addFiles = async (files: File[]) => {
    const results = await Promise.all(files.map(fileToAttachment))
    addAttachments(
      results.flatMap((r) => (r.ok ? [r.attachment] : [])),
      results.flatMap((r) => (r.ok ? [] : [r.error])),
    )
  }

  const pick = async () => {
    const urls = await getBridge().files.pickImages()
    const results = urls.map((u) => checkDataUrl(u))
    addAttachments(
      results.flatMap((r) => (r.ok ? [r.attachment] : [])),
      results.flatMap((r) => (r.ok ? [] : [r.error])),
    )
  }

  /** Screenshot → screen: uses the attached images, or asks for one. */
  const fromScreenshot = async () => {
    if (busy) return
    let images = attachments
    if (!images.length) {
      const results = (await getBridge().files.pickImages()).map((u) => checkDataUrl(u))
      results.forEach((r) => !r.ok && emit({ type: 'toast', level: 'error', message: r.error }))
      images = results.flatMap((r) => (r.ok ? [r.attachment] : [])).slice(0, MAX_ATTACHMENTS)
      if (!images.length) return
    }
    const t = text
    setText('')
    setAttachments([])
    void screenshotToScreen(images, t)
  }

  const onPaste = (e: ClipboardEvent) => {
    const files = imageFiles(e.clipboardData)
    if (!files.length) return
    e.preventDefault()
    void addFiles(files)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void addFiles(imageFiles(e.dataTransfer))
  }

  const submit = () => {
    if (busy) return
    const t = text.trim()
    if (!t && !attachments.length) return
    setText('')
    setAttachments([])
    void sendChatMessage(t, attachments)
  }

  const chooseCommand = (name: string) => {
    setText(`/${name} `)
    setMenuIndex(0)
    inputRef.current?.focus()
  }

  return (
    <div
      className={cn('relative border-t border-line p-2', dragging && 'bg-brand/10')}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      {menu.length > 0 && (
        <div
          role="listbox"
          aria-label="Commands"
          className="absolute bottom-full left-2 right-2 mb-1 overflow-hidden rounded-lg border border-line-strong bg-panel shadow-xl"
        >
          {menu.map((c, i) => (
            <button
              key={c.name}
              type="button"
              role="option"
              aria-selected={i === menuIndex}
              onMouseDown={(e) => {
                e.preventDefault()
                chooseCommand(c.name)
              }}
              className={cn(
                'flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left text-ui-md',
                i === menuIndex ? 'bg-panel-hover' : 'hover:bg-panel-hover',
              )}
            >
              <span className="font-mono text-ink">/{c.name}</span>
              <span className="truncate text-ui text-ink-3">{c.description}</span>
            </button>
          ))}
        </div>
      )}

      {chip && (
        <div className="mb-1.5 inline-flex max-w-full items-center gap-1 truncate rounded bg-panel-2 px-1.5 py-0.5 text-ui text-ink-2">
          {sel ? 'Element' : 'Screen'}: {chip}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5" aria-label="Attachments">
          {attachments.map((a, i) => (
            <div key={i} className="group relative">
              <img
                src={a.dataUrl}
                alt={a.name ?? `Attachment ${i + 1}`}
                className="h-12 w-16 rounded-md border border-line object-cover"
              />
              <button
                type="button"
                aria-label={`Remove ${a.name ?? `attachment ${i + 1}`}`}
                onClick={() => setAttachments((cur) => cur.filter((_, j) => j !== i))}
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-panel text-ink-2 shadow hover:text-ink"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="relative rounded-xl border border-transparent bg-panel-2 focus-within:border-brand">
        <Textarea
          ref={inputRef}
          data-testid="chat-input"
          rows={3}
          value={text}
          placeholder={
            interviewing
              ? 'Answer in your own words, or use the options above…'
              : sel
                ? 'Ask for options for this element…'
                : 'Ask for a page, a change, or variants. Type / for commands.'
          }
          onChange={(e) => {
            setText(e.target.value)
            setMenuIndex(0)
          }}
          onPaste={onPaste}
          onKeyDown={(e) => {
            if (menu.length) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const d = e.key === 'ArrowDown' ? 1 : -1
                setMenuIndex((i) => (i + d + menu.length) % menu.length)
                return
              }
              if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                e.preventDefault()
                chooseCommand(menu[menuIndex]!.name)
                return
              }
              if (e.key === 'Escape') {
                setText('')
                return
              }
            }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          className="min-h-[88px] rounded-xl border-0 bg-transparent px-3 pb-9 pt-2.5 text-ui-lg hover:border-0 focus:border-0"
        />
        <Button
          size="icon"
          variant="ghost"
          className="absolute bottom-2 left-2 h-6 w-6"
          onClick={() => void pick()}
          aria-label="Attach images"
          title="Attach images (or paste / drop them)"
        >
          <ImagePlus className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="absolute bottom-2 left-9 h-6 w-6"
          onClick={() => void fromScreenshot()}
          disabled={busy}
          aria-label="Turn a screenshot into a screen"
          title="Turn a screenshot into an editable screen"
          data-testid="chat-screenshot"
        >
          <ScanLine className="h-3.5 w-3.5" />
        </Button>
        {busy ? (
          <Button
            size="icon"
            variant="secondary"
            className="absolute bottom-2 right-2 h-6 w-6 rounded-full"
            onClick={stopChat}
            aria-label="Stop"
            data-testid="chat-stop"
            title="Stop"
          >
            <Square className="h-3 w-3 fill-current" />
          </Button>
        ) : (
          <Button
            size="icon"
            variant="primary"
            className="absolute bottom-2 right-2 h-6 w-6 rounded-full"
            onClick={submit}
            aria-label="Send"
            disabled={!text.trim() && !attachments.length}
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  )
}
