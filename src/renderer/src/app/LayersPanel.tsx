import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Frame,
  Image,
  Link,
  List,
  Plus,
  RectangleHorizontal,
  Square,
  TextCursorInput,
  Type,
} from 'lucide-react'
import type { Screen, ScreenId, VariantId } from '@shared/types'
import { cn } from '../lib/utils'
import { emit } from '../lib/event-bus'
import { currentVariant, useProject } from '../state/project-store'
import { useUI } from '../state/ui-store'
import {
  buildElementTree,
  pathTo,
  type ElementKind,
  type ElementNode,
} from '../features/canvas/element-tree'

const KIND_ICON: Record<ElementKind, typeof Frame> = {
  text: Type,
  image: Image,
  button: RectangleHorizontal,
  link: Link,
  input: TextCursorInput,
  list: List,
  container: Square,
}

const NO_SCREENS: Screen[] = []

/**
 * Left panel: screens, each expandable into the element tree of its current
 * variant (from data-dv-id nodes). Click a screen to select and focus it,
 * shift-click to add it; double-click its name to rename. Click an element to
 * select it on the canvas; hovering a row highlights it in the frame.
 * TODO(canvas workstream): variant history per screen, drag to reorder.
 */
export function LayersPanel() {
  const screens = useProject((s) => s.project?.screens ?? NO_SCREENS)
  const selected = useUI((s) => s.selectedScreenIds)
  const selectedEl = useUI((s) => s.selectedElement)
  const [expanded, setExpanded] = useState<Partial<Record<ScreenId, boolean>>>({})

  // A screen with no explicit choice opens while one of its elements is selected.
  const selectedElScreen = selectedEl?.screenId
  const isOpen = (id: ScreenId) => expanded[id] ?? selectedElScreen === id

  return (
    <div className="flex h-full flex-col" data-testid="layers-panel">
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
        {screens.length === 0 && (
          <div className="px-3 py-2 text-ui text-ink-3">Screens you make show up here.</div>
        )}
        {screens.map((s) => (
          <ScreenRow
            key={s.id}
            screen={s}
            selected={selected.includes(s.id)}
            open={isOpen(s.id)}
            onToggle={() => setExpanded((e) => ({ ...e, [s.id]: !isOpen(s.id) }))}
          />
        ))}
      </div>
    </div>
  )
}

function ScreenRow({
  screen,
  selected,
  open,
  onToggle,
}: {
  screen: Screen
  selected: boolean
  open: boolean
  onToggle(): void
}) {
  const selectScreens = useUI((s) => s.selectScreens)
  const updateScreen = useProject((s) => s.updateScreen)
  const [editing, setEditing] = useState(false)
  const variant = currentVariant(screen)
  const html = variant?.html ?? ''
  const tree = useMemo(() => (open ? buildElementTree(html) : []), [open, html])
  const Chevron = open ? ChevronDown : ChevronRight

  return (
    <div>
      <div
        role="treeitem"
        aria-selected={selected}
        aria-expanded={open}
        data-testid={`layer-screen-${screen.id}`}
        onClick={(e) => {
          if (e.shiftKey) {
            const ids = useUI.getState().selectedScreenIds
            selectScreens(
              ids.includes(screen.id) ? ids.filter((x) => x !== screen.id) : [...ids, screen.id],
            )
            return
          }
          selectScreens([screen.id])
          emit({ type: 'canvas/focus-screen', screenId: screen.id })
        }}
        onDoubleClick={() => setEditing(true)}
        className={cn(
          'flex h-7 w-full cursor-default items-center gap-1 pr-3 pl-1 text-left text-ui-md',
          selected ? 'bg-brand/20 text-ink' : 'text-ink-2 hover:bg-panel-hover',
        )}
      >
        <button
          className="flex h-4 w-4 shrink-0 items-center justify-center text-ink-3 hover:text-ink"
          title={open ? 'Collapse' : 'Expand'}
          aria-label={open ? 'Collapse' : 'Expand'}
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <Chevron className="h-3 w-3" />
        </button>
        <Frame className="h-3 w-3 shrink-0" />
        {editing ? (
          <RenameInput
            value={screen.name}
            onDone={(name) => {
              setEditing(false)
              if (name && name !== screen.name) updateScreen(screen.id, { name })
            }}
          />
        ) : (
          <span className="truncate">{screen.name}</span>
        )}
        <span className="ml-auto text-ui text-ink-3">
          {screen.variants.filter((v) => v.status === 'ready').length}
        </span>
      </div>
      {open && variant && (
        <ElementTree screenId={screen.id} variantId={variant.id} tree={tree} empty={!html.trim()} />
      )}
      {open && !variant && <div className="py-1 pl-9 text-ui text-ink-3">No design yet</div>}
    </div>
  )
}

function RenameInput({ value, onDone }: { value: string; onDone(v: string | null): void }) {
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const finish = (v: string | null) => {
    if (done.current) return
    done.current = true
    onDone(v)
  }
  return (
    <input
      ref={ref}
      aria-label="Screen name"
      defaultValue={value}
      className="min-w-0 flex-1 rounded-sm border border-brand bg-panel-2 px-1 text-ui-md text-ink outline-none"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(e.currentTarget.value.trim())
        else if (e.key === 'Escape') finish(null)
      }}
      onBlur={(e) => finish(e.currentTarget.value.trim())}
    />
  )
}

function ElementTree({
  screenId,
  variantId,
  tree,
  empty,
}: {
  screenId: ScreenId
  variantId: VariantId
  tree: ElementNode[]
  empty: boolean
}) {
  const selectedId = useUI((s) =>
    s.selectedElement?.screenId === screenId ? s.selectedElement.elementId : null,
  )
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  // Ancestors of the selected element are always shown.
  const forcedOpen = useMemo(
    () => new Set(selectedId ? pathTo(tree, selectedId).slice(0, -1) : []),
    [tree, selectedId],
  )

  if (empty) return <div className="py-1 pl-9 text-ui text-ink-3">No design yet</div>
  if (!tree.length) return <div className="py-1 pl-9 text-ui text-ink-3">No layers</div>

  const rows: { node: ElementNode; depth: number }[] = []
  const visit = (nodes: ElementNode[], depth: number) => {
    for (const n of nodes) {
      rows.push({ node: n, depth })
      if (n.children.length && (!collapsed[n.id] || forcedOpen.has(n.id)))
        visit(n.children, depth + 1)
    }
  }
  visit(tree, 0)

  return (
    <div role="group">
      {rows.map(({ node, depth }) => (
        <ElementRow
          key={node.id}
          node={node}
          depth={depth}
          selected={node.id === selectedId}
          open={!collapsed[node.id] || forcedOpen.has(node.id)}
          onToggle={() => setCollapsed((c) => ({ ...c, [node.id]: !c[node.id] }))}
          screenId={screenId}
          variantId={variantId}
        />
      ))}
    </div>
  )
}

function ElementRow({
  node,
  depth,
  selected,
  open,
  onToggle,
  screenId,
  variantId,
}: {
  node: ElementNode
  depth: number
  selected: boolean
  open: boolean
  onToggle(): void
  screenId: ScreenId
  variantId: VariantId
}) {
  const ref = useRef<HTMLDivElement>(null)
  const selectElement = useUI((s) => s.selectElement)
  const hoverElement = useUI((s) => s.hoverElement)
  const Icon = KIND_ICON[node.kind]
  const Chevron = open ? ChevronDown : ChevronRight

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])

  const sel = { screenId, variantId, elementId: node.id }
  return (
    <div
      ref={ref}
      role="treeitem"
      aria-selected={selected}
      data-testid={`layer-el-${node.id}`}
      title={`<${node.tag}>`}
      onClick={() => selectElement(sel)}
      onPointerEnter={() => hoverElement(sel)}
      onPointerLeave={() => hoverElement(null)}
      className={cn(
        'flex h-7 cursor-default items-center gap-1 pr-3 text-ui-md',
        selected ? 'bg-brand/20 text-ink' : 'text-ink-2 hover:bg-panel-hover',
      )}
      style={{ paddingLeft: 20 + depth * 12 }}
    >
      {node.children.length ? (
        <button
          className="flex h-4 w-4 shrink-0 items-center justify-center text-ink-3 hover:text-ink"
          aria-label={open ? 'Collapse' : 'Expand'}
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
        >
          <Chevron className="h-3 w-3" />
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}
      <Icon className="h-3 w-3 shrink-0 text-ink-3" />
      <span className="truncate">{node.label}</span>
    </div>
  )
}
