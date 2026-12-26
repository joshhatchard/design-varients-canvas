import {
  Blend,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Layers3,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import { isMicroflow, type Screen, type VariantGroup } from '@shared/types'
import { firstNewElementId } from '@shared/html/sections'
import { Button } from '../../components/ui/button'
import { Chip } from '../../components/ui/badge'
import { Kbd } from '../../components/ui/kbd'
import { cn } from '../../lib/utils'
import { emit } from '../../lib/event-bus'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { dismissGroup, moreLikeThis, regenerateGroup } from '../../state/generation'
import { compareGroup, mixGroup, pickOption } from './actions'
import { activeGroupFor, cycleSlot, elementName, groupVariants, variantLetter } from './model'
import { LetterChip } from './parts'
import { ScaledFrame } from './ScaledFrame'
import { useDifferences } from './useDifferences'
import { useFlipSlot } from './useVariantKeys'

const THUMB_W = 96
const THUMB_H = 62

/**
 * The pick bar (Figma frame 3.2): docked above the tool pill for the active
 * group. "Pricing · 3 variants · pick one", "2 of 3" and G; small A / B / C
 * thumbnails between ‹ › (click to flip that option onto the screen,
 * double-click to keep it); Regenerate all, Compare, More like B, Keep B.
 * Not shown for a microflow's ways: those are picked on their own cards, and
 * the tray would sit over the captions under them.
 */
export function VariantTray() {
  const project = useProject((s) => s.project)
  const selected = useUI((s) => s.selectedScreenIds)
  const active = activeGroupFor(project, selected)
  // Microflow ways are picked on their cards; the tray would cover their captions.
  if (!active || isMicroflow(active.screen)) return null
  return <Tray key={active.group.id} screen={active.screen} group={active.group} />
}

function Tray({ screen, group }: { screen: Screen; group: VariantGroup }) {
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const [slot, setSlot] = useFlipSlot(screen, group)
  const options = groupVariants(screen, group)
  const n = options.length
  const shown = slot > 0 ? options[slot - 1] : undefined
  const letter = slot > 0 ? variantLetter(slot - 1) : null
  const elementId = group.scope.kind === 'element' ? group.scope.elementId : null
  const diffs = useDifferences(options, elementId)
  // Page options made from the current page (e.g. new sections added under the
  // hero) open their thumbnail where they start to differ, not at the top.
  const baseHtml = elementId
    ? ''
    : (screen.variants.find((v) => v.id === group.baseVariantId)?.html ?? '')
  const title = elementId
    ? `${elementName(screen.variants.find((v) => v.id === screen.currentVariantId)?.html ?? options[0]?.html ?? '', elementId)} · ${screen.name}`
    : screen.name

  return (
    <div
      data-testid="variant-tray"
      role="region"
      aria-label="Variants"
      // Centre on the canvas area not covered by floating panels (Workspace sets the vars).
      style={{
        left: 'calc(var(--dv-safe-left, 0px) + (100% - var(--dv-safe-left, 0px) - var(--dv-safe-right, 0px)) / 2)',
        maxWidth: 'calc(100% - var(--dv-safe-left, 0px) - var(--dv-safe-right, 0px) - 24px)',
      }}
      className="pointer-events-auto absolute bottom-[60px] z-10 w-[404px] -translate-x-1/2 rounded-xl bg-panel p-3 shadow-[var(--shadow-panel)]"
    >
      <div className="flex items-center gap-2">
        {group.status === 'generating' ? (
          <Loader2 className="h-4 w-4 animate-spin text-ink-3" />
        ) : (
          <Layers3 className="h-4 w-4 text-ink-2" />
        )}
        <button
          className="min-w-0 truncate text-left text-ui-lg text-ink hover:underline"
          onClick={() =>
            emit({ type: 'canvas/focus-group', screenId: screen.id, groupId: group.id })
          }
          title="Show on canvas (G)"
        >
          {title}
        </button>
        <span className="shrink-0 text-ui-md text-ink-3">
          {n} {elementId ? 'options' : 'variants'} ·{' '}
          {group.status === 'generating' ? 'generating' : 'pick one'}
        </span>
        <span className="ml-auto shrink-0 text-ui-md text-ink-2">
          {slot > 0 ? `${slot} of ${n}` : 'Original'}
        </span>
        <Kbd binding="G" />
        <button
          className="flex h-5 w-5 items-center justify-center rounded text-ink-3 hover:bg-panel-hover hover:text-ink"
          title="Dismiss (kept in history)"
          aria-label="Dismiss"
          onClick={() => dismissGroup(screen.id, group.id)}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-1">
        <button
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-2 hover:bg-panel-hover hover:text-ink"
          aria-label="Previous option"
          onClick={() => setSlot(cycleSlot(slot, n, -1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 flex-1 justify-center gap-2 overflow-x-auto">
          {options.map((v, i) => {
            const on = slot === i + 1
            return (
              <button
                key={v.id}
                data-testid="tray-thumb"
                className="shrink-0 text-left"
                style={{ width: THUMB_W }}
                disabled={!v.html}
                title={[v.label, diffs[i], v.rationale].filter(Boolean).join('\n')}
                aria-pressed={on}
                onClick={() => setSlot(on ? 0 : i + 1)}
                onDoubleClick={() => v.status === 'ready' && pickOption(screen.id, group.id, v.id)}
              >
                <div
                  className={cn(
                    'overflow-hidden rounded-[4px] outline-offset-0',
                    on ? 'outline-2 outline-brand' : 'outline-1 outline-line-strong',
                  )}
                  style={{ outlineStyle: 'solid' }}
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
                        'flex items-center justify-center bg-panel-2 text-ui text-ink-3',
                        v.status !== 'error' && 'ai-shimmer',
                      )}
                      style={{ width: THUMB_W, height: THUMB_H }}
                    >
                      {v.status === 'error' ? 'Failed' : ''}
                    </div>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-ui-md">
                  <LetterChip letter={variantLetter(i)} active={on} />
                  <span className={cn('truncate', on ? 'text-ink' : 'text-ink-2')}>{v.label}</span>
                </div>
              </button>
            )
          })}
        </div>
        <button
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-2 hover:bg-panel-hover hover:text-ink"
          aria-label="Next option"
          onClick={() => setSlot(cycleSlot(slot, n, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => void regenerateGroup(screen.id, group.id)}>
          <RefreshCw className="h-3.5 w-3.5" /> Regenerate all
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title="Compare"
          onClick={() => compareGroup(screen, group)}
        >
          <Columns2 className="h-3.5 w-3.5" /> Compare
        </Button>
        {group.scope.kind === 'screen' &&
          options.filter((v) => v.status === 'ready').length > 1 && (
            <Button
              size="sm"
              variant="ghost"
              title="Build a page from sections of these options"
              onClick={() => mixGroup(screen, group)}
            >
              <Blend className="h-3.5 w-3.5" /> Mix
            </Button>
          )}
        <span className="ml-auto flex items-center gap-1">
          {shown?.status === 'ready' && (
            <>
              <Chip tone="ai" onClick={() => void moreLikeThis(screen.id, shown.id)}>
                <Sparkles /> More like {letter}
              </Chip>
              <Button
                size="sm"
                variant="primary"
                onClick={() => pickOption(screen.id, group.id, shown.id)}
              >
                <Check className="h-3.5 w-3.5" /> Keep {letter}
              </Button>
            </>
          )}
        </span>
      </div>
    </div>
  )
}
