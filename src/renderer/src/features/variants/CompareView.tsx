import { Blend, Check, Columns2, Copy, Monitor, Smartphone, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { DEVICE_SIZES } from '@shared/types'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Kbd } from '../../components/ui/kbd'
import { SegmentedControl } from '../../components/ui/segmented'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { keepAllAsPages, moreLikeThis } from '../../state/generation'
import { mixGroup, pickableColumns, pickFromCompare } from './actions'
import { describeDifferences } from './differences'
import { variantLetter } from './model'
import { LetterChip } from './parts'
import { ScaledFrame } from './ScaledFrame'
import { useVariantUI } from './variant-ui'

const PAD = 24
const GAP = 16

/**
 * Compare mode (Figma frame 3.5): the versions side by side at one scale,
 * scrolling together, each with its idea underneath and "Use this". The
 * current version, when shown, comes first and is marked. Desktop / Mobile
 * re-renders every column at that size; "Keep all as pages" turns every
 * option of a page group into its own screen. Keys (1..N, ← →, Enter, Esc)
 * are handled in useVariantKeys.
 */
export function CompareView() {
  const compare = useVariantUI((s) => s.compare)
  const close = useVariantUI((s) => s.closeCompare)
  const update = useVariantUI((s) => s.updateCompare)
  const screen = useProject((s) =>
    compare ? s.project?.screens.find((x) => x.id === compare.screenId) : undefined,
  )
  const tokens = useProject((s) => s.project?.designSystem.tokens)
  const [vw, setVw] = useState(() => window.innerWidth)

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  if (!compare || !screen || !tokens) return null
  const columns = compare.variantIds
    .map((id) => screen.variants.find((v) => v.id === id))
    .filter((v) => v !== undefined)
  const pickable = pickableColumns(screen, compare.variantIds)
  const group = compare.groupId
    ? screen.variantGroups.find((g) => g.id === compare.groupId)
    : undefined
  const size =
    compare.device === 'mobile'
      ? DEVICE_SIZES.mobile
      : compare.device === 'desktop'
        ? DEVICE_SIZES.desktop
        : screen.frame
  const colWidth = Math.max(
    220,
    Math.min(
      compare.device === 'mobile' ? 390 : Infinity,
      (vw - PAD * 2 - GAP * Math.max(0, columns.length - 1)) / Math.max(1, columns.length),
    ),
  )
  const elementId = group?.scope.kind === 'element' ? group.scope.elementId : null
  const diffs = describeDifferences(columns, elementId)

  return createPortal(
    <div
      role="dialog"
      aria-label="Compare variants"
      data-testid="compare-view"
      className="fixed inset-0 z-50 flex flex-col bg-app"
    >
      <div className="relative flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
        <Columns2 className="h-4 w-4 text-ink-2" />
        <span className="text-ui-lg font-medium text-ink">Compare</span>
        <span className="min-w-0 truncate text-ui-lg text-ink-3">· {screen.name}</span>
        {group && <Badge>{group.variantIds.length} variants</Badge>}
        <div className="absolute left-1/2 -translate-x-1/2">
          <SegmentedControl
            aria-label="Preview size"
            size="sm"
            value={compare.device ?? (screen.frame.width < 600 ? 'mobile' : 'desktop')}
            onValueChange={(device) => update({ device })}
            options={[
              {
                value: 'desktop',
                label: (
                  <span className="flex items-center gap-1.5">
                    <Monitor className="h-3.5 w-3.5" /> Desktop
                  </span>
                ),
              },
              {
                value: 'mobile',
                label: (
                  <span className="flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5" /> Mobile
                  </span>
                ),
              },
            ]}
          />
        </div>
        <div className="ml-auto flex items-center gap-2">
          {group?.scope.kind === 'screen' && (
            <Button
              size="sm"
              variant="ghost"
              title="Build a page from sections of these options"
              onClick={() => mixGroup(screen, group)}
            >
              <Blend className="h-3.5 w-3.5" /> Mix
            </Button>
          )}
          {group?.scope.kind === 'screen' && (
            <Button
              size="sm"
              variant="ghost"
              title="Make every option its own page"
              onClick={() => {
                keepAllAsPages(screen.id, group.id)
                close()
              }}
            >
              <Copy className="h-3.5 w-3.5" /> Keep all as pages
            </Button>
          )}
          <button
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-ink-3 hover:bg-panel-hover hover:text-ink"
            aria-label="Close compare"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto" style={{ padding: PAD }}>
        <div className="flex items-start justify-center" style={{ gap: GAP }}>
          {columns.map((v, col) => {
            const isCurrent = v.id === screen.currentVariantId
            const groupIndex = group ? group.variantIds.indexOf(v.id) : -1
            const key = pickable.indexOf(v.id)
            const focused = key >= 0 && key === compare.focus
            const letter = isCurrent ? 'Now' : groupIndex >= 0 ? variantLetter(groupIndex) : '·'
            return (
              <div
                key={v.id}
                data-testid="compare-column"
                style={{ width: colWidth }}
                className="shrink-0"
              >
                <div className="mb-3 flex h-6 items-center gap-2 text-ui-lg">
                  <LetterChip letter={letter} active={focused} />
                  <span className="truncate text-ink">{v.label}</span>
                  {isCurrent && <span className="ml-auto text-ui-md text-ink-3">Current</span>}
                </div>
                <div
                  className={cn(
                    'overflow-hidden rounded-[4px] shadow-[var(--shadow-frame)]',
                    focused && 'outline-2 outline-brand',
                  )}
                  style={focused ? { outlineStyle: 'solid' } : undefined}
                  onClick={() => key >= 0 && update({ focus: key })}
                >
                  {v.html ? (
                    <ScaledFrame
                      key={`${size.width}x${size.height}`}
                      frameId={`${screen.id}:${v.id}:cmp:${size.width}`}
                      html={v.html}
                      tokens={tokens}
                      frameWidth={size.width}
                      frameHeight={size.height}
                      width={colWidth}
                      highlightId={elementId}
                      streaming={v.status === 'streaming'}
                    />
                  ) : (
                    <div className="flex h-40 items-center justify-center bg-panel-2 text-ui text-ink-3">
                      {v.status === 'error' ? `Failed: ${v.error}` : 'Generating…'}
                    </div>
                  )}
                </div>
                {diffs[col] && (
                  <p data-testid="variant-diff" className="mt-3 text-ui-md text-ink-3">
                    {diffs[col]}
                  </p>
                )}
                {v.rationale && (
                  <p className="mt-2 text-ui-lg leading-5 text-ink-2">{v.rationale}</p>
                )}
                {!isCurrent && v.status === 'ready' && (
                  <div className="mt-4 flex items-center gap-2">
                    <Button
                      variant={focused ? 'primary' : 'secondary'}
                      onClick={() => pickFromCompare(v.id)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {group && groupIndex >= 0 ? 'Use this' : 'Restore'}
                    </Button>
                    <Button
                      variant="ghost"
                      title="More like this"
                      onClick={() => {
                        close()
                        void moreLikeThis(screen.id, v.id)
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" /> More like this
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
      {pickable.length > 0 && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-panel px-3 py-2 text-ui-md text-ink-2 shadow-[var(--shadow-panel)]">
          {pickable.slice(0, 9).map((_, i) => (
            <Kbd key={i} binding={String(i + 1)} />
          ))}
          <span className="mr-2">to pick,</span>
          <Kbd binding="ArrowLeft" />
          <Kbd binding="ArrowRight" />
          <span className="mr-2">to flip,</span>
          <Kbd binding="Escape" />
          <span>to close</span>
        </div>
      )}
    </div>,
    document.body,
  )
}
