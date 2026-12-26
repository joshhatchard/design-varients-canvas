import { useEffect, useRef, useState } from 'react'
import {
  Heading,
  History,
  Image,
  LayoutTemplate,
  Pilcrow,
  Plus,
  RectangleHorizontal,
  Shuffle,
  Sparkles,
  SquareMousePointer,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { isMicroflow, type CanvasViewport, type FrameRect, type Screen } from '@shared/types'
import { isBlankPage } from '@shared/html/edit'
import { BLOCKS, type BlockKind } from '@shared/html/edit'
import { Menu } from '../../components/ui/menu'
import { cn } from '../../lib/utils'
import { currentVariant, useProject } from '../../state/project-store'
import { tryMicroflowWays } from '../../state/generation'
import { useUI } from '../../state/ui-store'
import { showGroup } from '../variants/actions'
import { earlierGroups, groupTitle, timeAgo } from '../variants/model'
import { useCanvas } from './canvas-store'
import { canvasToScreen } from './viewport'
import { askAI, insertBlockAtSelection } from './edit-actions'

const NO_SCREENS: Screen[] = []
const BAR_H = 32
const GAP = 8

const ICONS: Record<BlockKind, LucideIcon> = {
  heading: Heading,
  paragraph: Pilcrow,
  button: SquareMousePointer,
  image: Image,
  card: RectangleHorizontal,
  section: LayoutTemplate,
}

/**
 * A small floating bar by the selection (screen space): "+" opens the block
 * menu (also "/"), "Ask AI" opens the chat with the selection as context.
 * Above the selected element's top-right corner, or centred above a selected
 * screen (its name and device toggle sit at the corners). "Earlier variants"
 * reopens a set the screen had before. Hidden while text is being edited.
 */
export function SelectionToolbar({ viewport }: { viewport: CanvasViewport }) {
  const sel = useUI((s) => s.selectedElement)
  const selectedIds = useUI((s) => s.selectedScreenIds)
  const screens = useProject((s) => s.project?.screens ?? NO_SCREENS)
  const box = useCanvas((s) => s.selectionBox)
  const editing = useCanvas((s) => s.editingText)
  const menuOpen = useCanvas((s) => s.insertMenuOpen)
  const setMenu = useCanvas((s) => s.setInsertMenu)

  // A new selection (e.g. a click inside a frame, which the menu can't see) closes the menu.
  const selKey = sel ? `${sel.screenId}/${sel.elementId}` : selectedIds.join(',')
  const prevKey = useRef(selKey)
  useEffect(() => {
    if (prevKey.current === selKey) return
    prevKey.current = selKey
    setMenu(false)
  }, [selKey, setMenu])

  let anchor: Anchor | null = null
  // A selected microflow with something in it offers "Try 3 ways".
  let flowId: Screen['id'] | null = null
  if (sel) {
    const frame = screens.find((x) => x.id === sel.screenId)?.frame
    if (box && box.screenId === sel.screenId && box.elementId === sel.elementId)
      anchor = frame
        ? placeOverElement(viewport, box.rect, frame)
        : place(viewport, box.rect, 'right')
  } else if (selectedIds.length === 1) {
    const s = screens.find((x) => x.id === selectedIds[0])
    // Above the name label and device toggle (~26px above the frame), and above
    // the flip bar (~52px) when the screen has options open. With no room above,
    // beside the frame's top-right corner rather than over its label.
    const open = s?.variantGroups.some((g) => g.status === 'open' || g.status === 'generating')
    if (s) anchor = placeOverScreen(viewport, s.frame, open ? 56 : 30)
    const html = s && isMicroflow(s) ? currentVariant(s)?.html : undefined
    if (s && html && !isBlankPage(html) && s.variantGroups.every((g) => g.status !== 'generating'))
      flowId = s.id
  }

  const targetId = sel?.screenId ?? (selectedIds.length === 1 ? selectedIds[0] : undefined)
  const target = screens.find((x) => x.id === targetId)
  const earlier = target ? earlierGroups(target) : []

  if (editing && editing.screenId === (sel?.screenId ?? selectedIds[0])) return null
  if (!anchor) return menuOpen ? <InsertMenu style={{ left: '50%', top: '30%' }} /> : null
  return (
    <div
      className="absolute z-10"
      style={{
        left: anchor.left,
        top: anchor.top,
        transform:
          anchor.align === 'center'
            ? 'translateX(-50%)'
            : anchor.align === 'right'
              ? 'translateX(-100%)'
              : undefined,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    >
      <div
        data-testid="selection-toolbar"
        className="flex items-center gap-0.5 rounded-full bg-panel p-0.5 shadow-[var(--shadow-panel)]"
        style={{ height: BAR_H }}
      >
        <button
          type="button"
          data-testid="selection-insert"
          title="Add a block (/)"
          aria-label="Add a block"
          aria-expanded={menuOpen}
          onClick={() => setMenu(!menuOpen)}
          className={cn(
            'flex h-7 w-7 items-center justify-center rounded-full transition-colors',
            menuOpen ? 'bg-panel-hover text-ink' : 'text-ink-2 hover:bg-panel-hover hover:text-ink',
          )}
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          data-testid="selection-ask-ai"
          title="Ask AI about this (⌘K)"
          onClick={() => askAI()}
          className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-ui-md text-ink transition-colors hover:bg-panel-hover"
        >
          <Sparkles className="h-3.5 w-3.5 text-ai" strokeWidth={1.75} />
          Ask AI
        </button>
        {flowId && (
          <button
            type="button"
            data-testid="try-3-ways"
            title="Try 3 ways: the same content as three different interactions"
            onClick={() => void tryMicroflowWays(flowId)}
            className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-ui-md text-ink transition-colors hover:bg-panel-hover"
          >
            <Shuffle className="h-3.5 w-3.5 text-ai" strokeWidth={1.75} />
            Try 3 ways
          </button>
        )}
        {target && earlier.length > 0 && (
          // Keys in the menu stay there: arrows would nudge the screen.
          <span className="flex" onKeyDown={(e) => e.stopPropagation()}>
            <Menu
              key={selKey}
              align="end"
              className="max-w-80"
              items={earlier.map((g) => ({
                label: `${timeAgo(g.createdAt)} · ${groupTitle(g)}`,
                onSelect: () => showGroup(target.id, g.id),
              }))}
              trigger={(props) => (
                <button
                  type="button"
                  data-testid="earlier-variants"
                  title="Reopen a set of variants this screen had before"
                  className="flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-ui-md text-ink transition-colors hover:bg-panel-hover"
                  {...props}
                >
                  <History className="h-3.5 w-3.5 text-ink-2" strokeWidth={1.75} />
                  Earlier variants
                </button>
              )}
            />
          </span>
        )}
      </div>
      {menuOpen && (
        <InsertMenu
          style={{
            top: BAR_H + 6,
            ...(anchor.align === 'center'
              ? { left: '50%', translate: '-50% 0' }
              : anchor.align === 'left'
                ? { left: 0 }
                : { right: 0 }),
          }}
        />
      )}
    </div>
  )
}

interface Anchor {
  left: number
  top: number
  /** Which edge of the bar `left` is: its centre, its right end or its left end. */
  align: 'right' | 'center' | 'left'
}

/** Roughly the widest the bar gets (insert, Ask AI, Try 3 ways, Earlier variants). */
const BAR_W = 400

/**
 * Over a selected screen: centred above its chrome (`extra` px of label, toggle
 * or flip bar). When that would leave the canvas, never clamp it down onto the
 * label: put it beside the frame's top-right corner instead, if there's room.
 */
function placeOverScreen(v: CanvasViewport, rect: FrameRect, extra: number): Anchor {
  const above = place(v, rect, 'center', extra)
  const top = canvasToScreen(v, rect.x + rect.width / 2, rect.y).y - GAP - BAR_H - extra
  if (top >= GAP) return above
  const corner = canvasToScreen(v, rect.x + rect.width, rect.y)
  const roomRight = typeof window === 'undefined' || corner.x + GAP + BAR_W < window.innerWidth
  if (roomRight) return { left: corner.x + GAP, top: Math.max(GAP, corner.y), align: 'left' }
  return above
}

/** Screen px above a frame taken by its name label and the device / Play-Edit toggle. */
const FRAME_CHROME = 28

/**
 * Over a selected element: above its top-right corner, but never on the
 * frame's name label or mode toggle. An element at the top of the frame would
 * put the bar right on them, so it goes above them instead (or below the
 * element when there's no room up there).
 */
function placeOverElement(v: CanvasViewport, rect: FrameRect, frame: FrameRect): Anchor {
  const a = place(v, rect, 'right')
  const frameTop = canvasToScreen(v, frame.x, frame.y).y
  const chromeTop = frameTop - FRAME_CHROME
  if (a.top >= frameTop || a.top + BAR_H <= chromeTop) return a
  const above = chromeTop - GAP - BAR_H
  if (above >= GAP) return { ...a, top: above }
  return { ...a, top: canvasToScreen(v, rect.x + rect.width, rect.y + rect.height).y + GAP }
}

/** Screen-space spot for the bar above `rect` (canvas space); below it when there's no room. */
function place(v: CanvasViewport, rect: FrameRect, align: 'right' | 'center', extra = 0): Anchor {
  const x = align === 'center' ? rect.x + rect.width / 2 : rect.x + rect.width
  const p = canvasToScreen(v, x, rect.y)
  let top = p.y - GAP - BAR_H - extra
  if (top < GAP) {
    const below = canvasToScreen(v, x, rect.y + rect.height).y + GAP
    top = align === 'right' ? below : Math.max(GAP, top)
  }
  return { left: p.x, top, align }
}

/**
 * The quick-insert block menu: type to filter, arrows to move, Enter to add.
 * Blocks go after the selected element, or at the end of the selected page.
 */
export function InsertMenu({ style }: { style: React.CSSProperties }) {
  const setMenu = useCanvas((s) => s.setInsertMenu)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const q = query.trim().toLowerCase()
  const items = BLOCKS.filter((b) => !q || b.label.toLowerCase().includes(q) || b.kind.includes(q))
  const active = Math.min(index, Math.max(0, items.length - 1))

  useEffect(() => {
    const close = (e: PointerEvent) => {
      const t = e.target as Element | null
      if (ref.current?.contains(t) || t?.closest?.('[data-testid="selection-insert"]')) return
      setMenu(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [setMenu])

  const pick = (kind: BlockKind) => {
    setMenu(false)
    insertBlockAtSelection(kind)
  }

  return (
    <div
      ref={ref}
      data-testid="insert-menu"
      role="dialog"
      aria-label="Add a block"
      className="absolute z-20 w-60 overflow-hidden rounded-lg border border-line bg-panel p-1 shadow-[var(--shadow-panel)]"
      style={style}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        autoFocus
        aria-label="Filter blocks"
        placeholder="Add a block…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setIndex(0)
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setIndex((active + 1) % Math.max(1, items.length))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setIndex((active - 1 + items.length) % Math.max(1, items.length))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            const b = items[active]
            if (b) pick(b.kind)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setMenu(false)
          }
        }}
        className="mb-1 h-8 w-full rounded-md bg-panel-2 px-2 text-ui-md text-ink outline-none placeholder:text-ink-3"
      />
      <div role="listbox" aria-label="Blocks">
        {items.map((b, i) => {
          const Icon = ICONS[b.kind]
          return (
            <button
              key={b.kind}
              type="button"
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setIndex(i)}
              onClick={() => pick(b.kind)}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left',
                i === active ? 'bg-panel-hover' : '',
              )}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line text-ink-2">
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block text-ui-md text-ink">{b.label}</span>
                <span className="block truncate text-ui text-ink-3">{b.description}</span>
              </span>
            </button>
          )
        })}
        {!items.length && <div className="px-2 py-2 text-ui text-ink-3">No blocks match.</div>}
      </div>
    </div>
  )
}
