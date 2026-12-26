import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Frame,
  Image,
  Link,
  List,
  Plus,
  RectangleHorizontal,
  TextCursorInput,
  Type,
} from 'lucide-react'
import type { Screen, ScreenId, VariantId } from '@shared/types'
import { useCanvas, type MenuTarget } from '../features/canvas/canvas-store'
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
  // Figma shows containers as frames (#).
  container: Frame,
}

const NO_SCREENS: Screen[] = []

const rowBase = 'mx-2 flex h-7 cursor-default items-center gap-1.5 rounded-sm pr-2 text-ui-md'

function openMenu(e: React.MouseEvent, target: MenuTarget) {
  e.preventDefault()
  e.stopPropagation()
  useCanvas.getState().openContextMenu({ x: e.clientX, y: e.clientY, target })
}

/**
 * Left panel, per the Figma frames: a Pages list (one row per screen) and a
 * Layers tree for the focused screen (the one holding the selected element,
 * else the first selected screen). Click a page to select and focus it,
 * shift-click to add it, double-click to rename. Click a layer to select it
 * on the canvas; hovering outlines it in the frame. Right-click opens the
 * canvas menu for the page or element.
 * TODO(canvas workstream): variant history per screen, drag to reorder.
 */
export function LayersPanel() {
  const screens = useProject((s) => s.project?.screens ?? NO_SCREENS)
  const selected = useUI((s) => s.selectedScreenIds)
  const elScreenId = useUI((s) => s.selectedElement?.screenId)
  const focusId = elScreenId ?? selected[0]
  const focused = screens.find((s) => s.id === focusId)

  return (
    <div className="flex h-full flex-col overflow-y-auto pb-2" data-testid="layers-panel">
      <SectionHeader
        title="Pages"
        action={{
          label: 'Add screen',
          run: () => emit({ type: 'chat/focus-input', prefill: 'Add a ' }),
        }}
      />
      <div role="tree" aria-label="Pages">
        {screens.length === 0 && (
          <div className="px-4 py-1 text-ui text-ink-3">Screens you make show up here.</div>
        )}
        {screens.map((s) => (
          <PageRow key={s.id} screen={s} selected={selected.includes(s.id)} />
        ))}
      </div>
      <div className="mx-3 my-2 border-t border-line" />
      <SectionHeader title="Layers" />
      {focused ? (
        <LayerTree screen={focused} />
      ) : (
        <div className="px-4 py-1 text-ui text-ink-3">Select a screen to see its layers.</div>
      )}
    </div>
  )
}

function SectionHeader({
  title,
  action,
}: {
  title: string
  action?: { label: string; run(): void }
}) {
  return (
    <div className="flex h-8 shrink-0 items-center justify-between px-4 pt-1">
      <span className="dv-eyebrow text-ui font-medium text-ink-2">{title}</span>
      {action && (
        <button
          className="flex h-6 w-6 items-center justify-center rounded-sm text-ink-3 hover:bg-panel-hover hover:text-ink"
          title={action.label}
          aria-label={action.label}
          onClick={action.run}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

function PageRow({ screen, selected }: { screen: Screen; selected: boolean }) {
  const selectScreens = useUI((s) => s.selectScreens)
  const updateScreen = useProject((s) => s.updateScreen)
  const [editing, setEditing] = useState(false)

  return (
    <div
      role="treeitem"
      aria-selected={selected}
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
      onContextMenu={(e) => {
        if (!useUI.getState().selectedScreenIds.includes(screen.id)) selectScreens([screen.id])
        openMenu(e, { kind: 'screen', screenId: screen.id })
      }}
      className={cn(
        rowBase,
        'pl-2',
        selected ? 'bg-panel-hover text-ink' : 'text-ink-2 hover:bg-panel-2',
      )}
    >
      <FileText className="h-3.5 w-3.5 shrink-0 text-ink-3" strokeWidth={1.5} />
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
    </div>
  )
}

/** The focused screen as a root frame row with its element tree under it. */
function LayerTree({ screen }: { screen: Screen }) {
  const selectScreens = useUI((s) => s.selectScreens)
  const rootSelected = useUI(
    (s) =>
      !s.selectedElement &&
      s.selectedScreenIds.length === 1 &&
      s.selectedScreenIds[0] === screen.id,
  )
  const [open, setOpen] = useState(true)
  const variant = currentVariant(screen)
  const html = variant?.html ?? ''
  const tree = useMemo(() => buildElementTree(html), [html])
  const Chevron = open ? ChevronDown : ChevronRight

  return (
    <div role="tree" aria-label="Layers">
      <div
        role="treeitem"
        aria-selected={rootSelected}
        aria-expanded={open}
        data-testid={`layer-root-${screen.id}`}
        onClick={() => selectScreens([screen.id])}
        onContextMenu={(e) => openMenu(e, { kind: 'screen', screenId: screen.id })}
        className={cn(
          rowBase,
          'pl-1',
          rootSelected ? 'bg-brand-subtle text-ink' : 'text-ink-2 hover:bg-panel-2',
        )}
      >
        <button
          className="flex h-4 w-4 shrink-0 items-center justify-center text-ink-3 hover:text-ink"
          aria-label={open ? 'Collapse' : 'Expand'}
          onClick={(e) => {
            e.stopPropagation()
            setOpen((o) => !o)
          }}
        >
          <Chevron className="h-3 w-3" />
        </button>
        <Frame className="h-3.5 w-3.5 shrink-0 text-ink-3" strokeWidth={1.5} />
        <span className="truncate">{screen.name}</span>
      </div>
      {open &&
        (variant ? (
          <ElementTree
            screenId={screen.id}
            variantId={variant.id}
            tree={tree}
            empty={!html.trim()}
          />
        ) : (
          <div className="py-1 pl-10 text-ui text-ink-3">No design yet</div>
        ))}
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
      className="min-w-0 flex-1 rounded-xs border border-select bg-panel-2 px-1 text-ui-md text-ink outline-none"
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

  if (empty) return <div className="py-1 pl-10 text-ui text-ink-3">No design yet</div>
  if (!tree.length) return <div className="py-1 pl-10 text-ui text-ink-3">No layers</div>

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
      onContextMenu={(e) => {
        selectElement(sel)
        openMenu(e, { kind: 'element', ...sel })
      }}
      className={cn(rowBase, selected ? 'bg-brand-subtle text-ink' : 'text-ink-2 hover:bg-panel-2')}
      style={{ paddingLeft: 20 + depth * 16 }}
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
      <Icon className="h-3.5 w-3.5 shrink-0 text-ink-3" strokeWidth={1.5} />
      <span className="truncate">{node.label}</span>
    </div>
  )
}
