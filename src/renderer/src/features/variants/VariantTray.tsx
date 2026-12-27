import { useState } from 'react'
import {
  Blend,
  Columns2,
  GripVertical,
  Loader2,
  RefreshCw,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react'
import { isMicroflow, type Screen, type Variant, type VariantGroup } from '@shared/types'
import { streamStage } from './differences'
import { firstNewElementId } from '@shared/html/sections'
import { Button } from '../../components/ui/button'
import { Checkbox } from '../../components/ui/checkbox'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { dismissGroup, moreLikeThis, regenerateGroup } from '../../state/generation'
import { compareGroup, confirmOptions, mixGroup, optionsToKeep, pickOption } from './actions'
import { activeGroupFor, elementName, groupVariants, variantLetter } from './model'
import { useCanvas } from '../canvas/canvas-store'
import { ScaledFrame } from './ScaledFrame'
import { useDifferences } from './useDifferences'
import { useFlipSlot } from './useVariantKeys'
import { useVariantUI } from './variant-ui'

const THUMB_W = 136
const THUMB_H = 84
const PANEL_W = 340
const GAP = 64
/** Header middle, where the connector meets the panel. */
const ANCHOR_Y = 26

/**
 * The variants panel (Josh's "Like this one" microflow): a floating card beside
 * what the variants are for, joined to it by a curved line. Options are listed
 * top to bottom as a thumbnail and a name; click one to try it on the screen,
 * then Confirm variant to keep it or Cancel to go back to the original. Tick two
 * or more to save each as its own frame instead. Drag the header to move the
 * panel. Not shown for a microflow's ways: those are live prototypes picked on
 * their own cards.
 */
export function VariantTray() {
  const project = useProject((s) => s.project)
  const selected = useUI((s) => s.selectedScreenIds)
  const active = activeGroupFor(project, selected)
  if (!active || isMicroflow(active.screen)) return null
  return <Tray key={active.group.id} screen={active.screen} group={active.group} />
}

function Tray({ screen, group }: { screen: Screen; group: VariantGroup }) {
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const vp = useProject((s) => s.project!.viewport)
  const selectionBox = useCanvas((s) => s.selectionBox)
  const [slot, setSlot] = useFlipSlot(screen, group)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const options = groupVariants(screen, group)
  const n = options.length
  const ticked = useVariantUI((s) => s.chosen[group.id])
  const toggleChosen = useVariantUI((s) => s.toggleChosen)
  const openRemix = useVariantUI((s) => s.openRemix)
  const canRemix = group.status === 'open' && options.filter((v) => v.status === 'ready').length > 1
  const keep = optionsToKeep(screen, group)
  const letters = keep.map((v) => variantLetter(options.indexOf(v))).join(', ')
  const elementId = group.scope.kind === 'element' ? group.scope.elementId : null
  const diffs = useDifferences(options, elementId)
  const baseHtml = elementId
    ? ''
    : (screen.variants.find((v) => v.id === group.baseVariantId)?.html ?? '')
  const subject = elementId
    ? elementName(
        screen.variants.find((v) => v.id === screen.currentVariantId)?.html ??
          options[0]?.html ??
          '',
        elementId,
      )
    : screen.name

  // What the variants are for, in canvas space: the selected section, or the screen.
  const target =
    elementId && selectionBox?.screenId === screen.id && selectionBox.elementId === elementId
      ? selectionBox.rect
      : screen.frame
  const toScreen = (x: number, y: number) => ({ x: (x - vp.x) * vp.zoom, y: (y - vp.y) * vp.zoom })
  const a = toScreen(target.x + target.width, target.y + Math.min(target.height, 400) / 2)
  const top = toScreen(target.x, target.y)
  const area = document.querySelector('[data-testid="canvas-area"]')?.getBoundingClientRect()
  const chat = document.querySelector('[data-testid="agent-panel"]')?.closest('aside')
  const chatLeft =
    area && chat ? chat.getBoundingClientRect().left - area.left : (area?.width ?? 1200)
  const maxX = Math.max(12, Math.min(area?.width ?? 1200, chatLeft) - PANEL_W - 12)
  const px = Math.max(12, Math.min(maxX, a.x + GAP)) + offset.x
  const py = Math.max(12, top.y) + offset.y
  const b = { x: px, y: py + ANCHOR_Y }
  const bend = Math.max(24, Math.abs(b.x - a.x) / 2)

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    const s = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
    const el = e.currentTarget
    el.setPointerCapture?.(e.pointerId)
    const move = (ev: PointerEvent) =>
      setOffset({ x: s.ox + ev.clientX - s.x, y: s.oy + ev.clientY - s.y })
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  return (
    <>
      <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible">
        <path
          d={`M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x - bend} ${b.y}, ${b.x} ${b.y}`}
          fill="none"
          stroke="var(--color-select)"
          strokeWidth={1.5}
        />
        <circle
          cx={a.x}
          cy={a.y}
          r={4}
          fill="var(--color-canvas)"
          stroke="var(--color-select)"
          strokeWidth={1.5}
        />
        <circle
          cx={b.x}
          cy={b.y}
          r={4}
          fill="var(--color-canvas)"
          stroke="var(--color-select)"
          strokeWidth={1.5}
        />
      </svg>
      <div
        data-testid="variant-tray"
        role="region"
        aria-label="Variants"
        style={{ left: px, top: py, width: PANEL_W }}
        className="pointer-events-auto absolute z-10 flex max-h-[calc(100%-24px)] flex-col rounded-xl bg-panel shadow-[var(--shadow-pop)]"
      >
        <div
          className="flex h-[52px] shrink-0 cursor-grab items-center gap-2 border-b border-line px-3 active:cursor-grabbing"
          onPointerDown={startDrag}
          title="Drag to move"
        >
          <GripVertical className="h-4 w-4 shrink-0 text-ink-3" />
          <span className="min-w-0 truncate text-ui-lg text-ink">{subject} variants</span>
          {group.status === 'generating' && (
            <Loader2
              className="h-3.5 w-3.5 shrink-0 animate-spin text-ink-3"
              aria-label="Generating"
            />
          )}
          <span className="shrink-0 text-ui-md text-ink-3">
            {slot > 0 ? `${slot} of ${n}` : `${n} options`}
          </span>
          <span className="ml-auto flex shrink-0 items-center">
            <IconBtn
              label="Regenerate all"
              onClick={() => void regenerateGroup(screen.id, group.id)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </IconBtn>
            <IconBtn label="Compare" onClick={() => compareGroup(screen, group)}>
              <Columns2 className="h-3.5 w-3.5" />
            </IconBtn>
            {group.scope.kind === 'screen' &&
              options.filter((v) => v.status === 'ready').length > 1 && (
                <IconBtn
                  label="Build a page from sections of these options"
                  onClick={() => mixGroup(screen, group)}
                >
                  <Blend className="h-3.5 w-3.5" />
                </IconBtn>
              )}
            <IconBtn label="Dismiss" onClick={() => dismissGroup(screen.id, group.id)}>
              <X className="h-3.5 w-3.5" />
            </IconBtn>
          </span>
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
          {options.map((v, i) => {
            const on = slot === i + 1
            return (
              <div
                key={v.id}
                className={cn(
                  'group/row flex items-center gap-4 rounded-lg p-1.5 transition-colors',
                  on ? 'bg-brand-subtle' : 'hover:bg-panel-hover',
                )}
              >
                {n > 1 && (
                  <Checkbox
                    className="-mr-2 shrink-0"
                    aria-label={`Choose ${variantLetter(i)}`}
                    title="Tick two or more to save each as its own frame"
                    disabled={v.status !== 'ready'}
                    checked={v.status === 'ready' && !!ticked?.includes(v.id)}
                    onCheckedChange={() => toggleChosen(group.id, v.id)}
                  />
                )}
                <button
                  data-testid="tray-thumb"
                  className="flex min-w-0 flex-1 items-center gap-4 text-left"
                  disabled={!v.html}
                  title={[diffs[i], v.rationale].filter(Boolean).join('\n') || undefined}
                  aria-pressed={on}
                  onClick={() => setSlot(on ? 0 : i + 1)}
                  onDoubleClick={() =>
                    v.status === 'ready' && pickOption(screen.id, group.id, v.id)
                  }
                >
                  <div
                    className={cn(
                      'shrink-0 overflow-hidden rounded-md',
                      on ? 'outline-2 outline-brand' : 'outline-1 outline-line-strong',
                    )}
                    style={{ outlineStyle: 'solid', width: THUMB_W, height: THUMB_H }}
                  >
                    {v.html ? (
                      <ScaledFrame
                        frameId={`${screen.id}:${v.id}:tray`}
                        html={v.html}
                        tokens={tokens}
                        frameWidth={screen.frame.width}
                        frameHeight={screen.frame.height}
                        width={THUMB_W}
                        cropHeight={THUMB_H}
                        highlightId={elementId}
                        scrollToId={baseHtml && v.html ? firstNewElementId(baseHtml, v.html) : null}
                        streaming={v.status === 'streaming'}
                      />
                    ) : (
                      <div
                        className={cn(
                          'flex h-full w-full items-center justify-center bg-panel-2 text-ui text-ink-3',
                          v.status !== 'error' && 'ai-shimmer',
                        )}
                      >
                        {v.status === 'error' ? 'Failed' : ''}
                      </div>
                    )}
                  </div>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className={cn('truncate text-ui-lg', on ? 'text-ink' : 'text-ink-2')}>
                      {v.label}
                    </span>
                    <LiveStage v={v} />
                  </span>
                </button>
                {on && v.status === 'ready' && (
                  <IconBtn
                    label={`More like ${variantLetter(i)}`}
                    onClick={() => void moreLikeThis(screen.id, v.id)}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-ai" />
                  </IconBtn>
                )}
              </div>
            )
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-line p-3">
          <Button
            className="mr-auto"
            size="md"
            variant="ghost"
            onClick={() => dismissGroup(screen.id, group.id)}
          >
            Cancel
          </Button>
          {canRemix && (
            <Button
              size="md"
              variant="secondary"
              title="Say what you like in each option and get new ones built from it"
              onClick={() => openRemix({ screenId: screen.id, groupId: group.id })}
            >
              <Shuffle className="h-3.5 w-3.5" /> Remix
            </Button>
          )}
          <Button
            size="md"
            variant="primary"
            disabled={!keep.length}
            title={keep.length ? `Keep ${letters}` : 'Pick an option first'}
            onClick={() => confirmOptions(screen, group)}
          >
            {keep.length > 1 ? `Save ${keep.length} as frames` : 'Confirm variant'}
          </Button>
        </div>
      </div>
    </>
  )
}

function IconBtn({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-panel-hover hover:text-ink"
    >
      {children}
    </button>
  )
}

/** While an option streams in: what it's writing now, and how far along it is. */
function LiveStage({ v }: { v: Variant }) {
  const stage = streamStage(v)
  if (!stage) return null
  return (
    <span data-testid="stream-stage" className="flex items-center gap-1.5 text-ui text-ai">
      <Loader2 className="h-3 w-3 animate-spin" />
      {stage.label}
      {stage.percent > 0 && <span className="text-ink-3">{stage.percent}%</span>}
    </span>
  )
}
