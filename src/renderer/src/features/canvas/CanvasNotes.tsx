import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, MessageSquare, RotateCcw, Trash2 } from 'lucide-react'
import type { CanvasNote, NoteColor, NoteId } from '@shared/types'
import { NOTE_COLORS } from '@shared/types'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useCanvas } from './canvas-store'

/** Sticky colours stay the same in light and dark, like paper. */
const STICKY_BG: Record<NoteColor, string> = {
  yellow: 'bg-amber-200',
  pink: 'bg-pink-200',
  blue: 'bg-sky-200',
  green: 'bg-emerald-200',
}

const STICKY_WIDTH = 200
const EMPTY: CanvasNote[] = []

/**
 * Sticky notes and comments, drawn inside the canvas's transformed layer
 * (canvas space). Stickies scale with the canvas; comment pins stay the same
 * size on screen. Drag either to move it; double-click a sticky (or click a
 * pin) to write. A note left empty is removed when you click away.
 */
export function CanvasNotes({ zoom }: { zoom: number }) {
  const notes = useProject((s) => s.project?.notes ?? EMPTY)
  return (
    <>
      {notes.map((n) =>
        n.kind === 'sticky' ? (
          <StickyNote key={n.id} note={n} zoom={zoom} />
        ) : (
          <CommentPin key={n.id} note={n} zoom={zoom} />
        ),
      )}
    </>
  )
}

/** Pointer-drag a note; returns handlers and whether the last press moved it. */
function useNoteDrag(note: CanvasNote, zoom: number) {
  const start = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(
    null,
  )
  const moved = useRef(false)
  return {
    moved,
    onPointerDown(e: React.PointerEvent<HTMLElement>) {
      // Keep the canvas from starting a marquee or deselecting.
      e.stopPropagation()
      if (e.button !== 0) return
      const t = e.target as HTMLElement
      if (t.closest('textarea, [data-no-drag]')) return
      start.current = { px: e.clientX, py: e.clientY, x: note.x, y: note.y, moved: false }
      moved.current = false
      // No pointer capture yet: capturing now would send the click to the note,
      // not to the pin or button under the pointer.
    },
    onPointerMove(e: React.PointerEvent<HTMLElement>) {
      const s = start.current
      if (!s) return
      const dx = (e.clientX - s.px) / zoom
      const dy = (e.clientY - s.py) / zoom
      if (!s.moved && Math.hypot(e.clientX - s.px, e.clientY - s.py) < 3) return
      if (!s.moved) e.currentTarget.setPointerCapture?.(e.pointerId)
      s.moved = true
      moved.current = true
      useProject
        .getState()
        .updateNote(note.id, { x: Math.round(s.x + dx), y: Math.round(s.y + dy) })
    },
    onPointerUp() {
      start.current = null
    },
  }
}

/** Shared text box: autofocus, Escape or click away to finish, empty notes vanish. */
function NoteText({ note, className }: { note: CanvasNote; className?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    // Next frame: the click that made the note must finish moving focus first.
    const raf = requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    })
    return () => cancelAnimationFrame(raf)
  }, [])
  const finish = () => {
    const { setEditingNote, editingNoteId } = useCanvas.getState()
    if (editingNoteId === note.id) setEditingNote(null)
    const current = useProject.getState().project?.notes?.find((n) => n.id === note.id)
    if (current && !current.text.trim()) useProject.getState().removeNote(note.id)
  }
  return (
    <textarea
      ref={ref}
      data-testid="note-text"
      aria-label={note.kind === 'sticky' ? 'Sticky note text' : 'Comment text'}
      value={note.text}
      placeholder={note.kind === 'sticky' ? 'Write something…' : 'Add a comment…'}
      onChange={(e) => useProject.getState().updateNote(note.id, { text: e.target.value })}
      onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey)))
          e.currentTarget.blur()
      }}
      className={cn('w-full resize-none bg-transparent outline-none', className)}
    />
  )
}

function StickyNote({ note, zoom }: { note: CanvasNote; zoom: number }) {
  const editing = useCanvas((s) => s.editingNoteId === note.id)
  const { moved: _moved, ...drag } = useNoteDrag(note, zoom)
  const color = note.color ?? 'yellow'
  return (
    <div
      data-testid="canvas-note"
      data-kind="sticky"
      data-note-id={note.id}
      className={cn(
        'group/note absolute flex flex-col rounded-[6px] text-neutral-900 shadow-[0_1px_2px_rgb(0_0_0/0.12),0_6px_16px_rgb(0_0_0/0.18)]',
        STICKY_BG[color],
        editing ? 'cursor-text' : 'cursor-grab active:cursor-grabbing',
      )}
      style={{ left: note.x, top: note.y, width: STICKY_WIDTH, minHeight: 140 }}
      {...drag}
      onDoubleClick={(e) => {
        e.stopPropagation()
        useCanvas.getState().setEditingNote(note.id)
      }}
    >
      <div className="flex h-7 items-center justify-end gap-1 px-1.5 opacity-0 transition-opacity group-hover/note:opacity-100 group-focus-within/note:opacity-100">
        {NOTE_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            data-no-drag
            data-testid={`note-color-${c}`}
            aria-label={`Make it ${c}`}
            onClick={() => useProject.getState().updateNote(note.id, { color: c })}
            className={cn(
              'h-3.5 w-3.5 rounded-full border border-black/15',
              STICKY_BG[c],
              c === color && 'ring-2 ring-black/40',
            )}
          />
        ))}
        <NoteDelete id={note.id} />
      </div>
      <div className="flex-1 px-4 pb-4 text-[15px] leading-snug">
        {editing ? (
          <NoteText note={note} className="min-h-[96px]" />
        ) : (
          <p className="min-h-[96px] whitespace-pre-wrap break-words">{note.text}</p>
        )}
      </div>
    </div>
  )
}

function CommentPin({ note, zoom }: { note: CanvasNote; zoom: number }) {
  const editing = useCanvas((s) => s.editingNoteId === note.id)
  const [open, setOpen] = useState(false)
  const { moved, ...drag } = useNoteDrag(note, zoom)
  const showCard = editing || open
  // Open the bubble to the left when there's no room on the right (the agent chat floats there).
  const pinRef = useRef<HTMLButtonElement>(null)
  const [flip, setFlip] = useState(false)
  useLayoutEffect(() => {
    if (!showCard || !pinRef.current) return
    const r = pinRef.current.getBoundingClientRect()
    const chat = document.querySelector('[data-testid="agent-panel"]')?.closest('aside')
    const limit = chat ? chat.getBoundingClientRect().left : window.innerWidth
    setFlip(r.right + 16 + 256 > limit)
  }, [showCard, note.x, note.y, zoom])
  return (
    <div
      data-testid="canvas-note"
      data-kind="comment"
      data-note-id={note.id}
      data-resolved={note.resolved ? 'true' : undefined}
      className="absolute origin-top-left"
      // Pins and their bubbles stay the same size on screen at any zoom.
      style={{
        left: note.x,
        top: note.y,
        transform: `scale(${1 / zoom})`,
        zIndex: showCard ? 5 : 1,
      }}
      {...drag}
    >
      <button
        ref={pinRef}
        type="button"
        data-testid="comment-pin"
        aria-label={note.resolved ? 'Resolved comment' : 'Comment'}
        aria-expanded={showCard}
        onClick={() => {
          if (moved.current) return
          setOpen((o) => !o)
        }}
        className={cn(
          'flex h-8 w-8 -translate-y-full cursor-grab items-center justify-center rounded-full rounded-bl-none shadow-[var(--shadow-pop)] transition-colors active:cursor-grabbing',
          note.resolved ? 'bg-panel text-ink-3 opacity-70' : 'bg-brand text-white',
        )}
      >
        {note.resolved ? <Check className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
      </button>
      {showCard && (
        <div
          data-testid="comment-card"
          data-no-drag
          data-flip={flip ? 'true' : undefined}
          className={cn(
            'absolute top-0 w-64 -translate-y-full rounded-lg bg-overlay p-3 text-ui-md text-ink shadow-[var(--shadow-pop)]',
            flip ? 'right-10' : 'left-10',
          )}
        >
          {editing ? (
            <NoteText note={note} className="min-h-[60px] text-ink placeholder:text-ink-3" />
          ) : (
            <p
              className="min-h-[24px] cursor-text whitespace-pre-wrap break-words"
              onDoubleClick={() => useCanvas.getState().setEditingNote(note.id)}
            >
              {note.text}
            </p>
          )}
          <div className="mt-3 flex items-center justify-end gap-1">
            <button
              type="button"
              data-testid="comment-resolve"
              // Keep the text box from blurring (and an empty comment vanishing) first.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                useProject.getState().updateNote(note.id, { resolved: !note.resolved })
                useCanvas.getState().setEditingNote(null)
                setOpen(false)
              }}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-ink-2 hover:bg-panel-hover hover:text-ink"
            >
              {note.resolved ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              {note.resolved ? 'Reopen' : 'Resolve'}
            </button>
            <NoteDelete id={note.id} className="h-7 w-7 text-ink-2 hover:bg-panel-hover" />
          </div>
        </div>
      )}
    </div>
  )
}

function NoteDelete({ id, className }: { id: NoteId; className?: string }) {
  return (
    <button
      type="button"
      data-no-drag
      data-testid="note-delete"
      aria-label="Delete"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        useCanvas.getState().setEditingNote(null)
        useProject.getState().removeNote(id)
      }}
      className={cn(
        'flex h-5 w-5 items-center justify-center rounded-md hover:bg-black/10',
        className,
      )}
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  )
}
