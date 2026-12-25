import { Check, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/ui/button'
import { useProject } from '../../state/project-store'
import { moreLikeThis } from '../../state/generation'
import { pickableColumns, pickFromCompare } from './actions'
import { variantLetter } from './model'
import { ScaledFrame } from './ScaledFrame'
import { useVariantUI } from './variant-ui'

const PAD = 24
const GAP = 16

/**
 * Compare mode: the chosen versions side by side at the same scale, full
 * height, scrolling together. The current version (if shown) comes first and
 * is marked; the others pick with their button or number keys 1..N.
 * Keys (1..N, Esc) are handled in useVariantKeys.
 */
export function CompareView() {
  const compare = useVariantUI((s) => s.compare)
  const close = useVariantUI((s) => s.closeCompare)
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
  const colWidth = Math.max(
    220,
    (vw - PAD * 2 - GAP * Math.max(0, columns.length - 1)) / Math.max(1, columns.length),
  )

  return createPortal(
    <div
      role="dialog"
      aria-label="Compare variants"
      data-testid="compare-view"
      className="fixed inset-0 z-50 flex flex-col bg-app"
    >
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line px-4">
        <div className="min-w-0 truncate text-ui-lg font-semibold">{compare.title}</div>
        <div className="flex items-center gap-3 text-ui text-ink-3">
          {pickable.length > 0 && <span>1–{pickable.length} to pick · Esc to close</span>}
          <button onClick={close} className="text-ink-3 hover:text-ink" aria-label="Close compare">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto" style={{ padding: PAD }}>
        <div className="flex items-start" style={{ gap: GAP }}>
          {columns.map((v) => {
            const isCurrent = v.id === screen.currentVariantId
            const groupIndex = group ? group.variantIds.indexOf(v.id) : -1
            const key = pickable.indexOf(v.id)
            return (
              <div key={v.id} style={{ width: colWidth }} className="shrink-0">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-ui-md">
                    <span className="font-semibold text-ink">
                      {isCurrent ? 'Now' : groupIndex >= 0 ? variantLetter(groupIndex) : '·'}
                    </span>
                    <span className="truncate text-ink-2" title={v.rationale}>
                      {v.label}
                    </span>
                  </div>
                  {!isCurrent && v.status === 'ready' && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        title="More like this"
                        onClick={() => {
                          close()
                          void moreLikeThis(screen.id, v.id)
                        }}
                      >
                        <Sparkles className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="primary" onClick={() => pickFromCompare(v.id)}>
                        <Check className="h-3 w-3" />{' '}
                        {group && groupIndex >= 0 ? 'Pick' : 'Restore'}
                        {key >= 0 && <span className="opacity-70">{key + 1}</span>}
                      </Button>
                    </div>
                  )}
                  {isCurrent && <span className="text-ui text-ink-3">Current</span>}
                </div>
                <div className="overflow-hidden rounded-md shadow-lg">
                  {v.html ? (
                    <ScaledFrame
                      frameId={`${screen.id}:${v.id}:cmp`}
                      html={v.html}
                      tokens={tokens}
                      frameWidth={screen.frame.width}
                      frameHeight={screen.frame.height}
                      width={colWidth}
                      highlightId={group?.scope.kind === 'element' ? group.scope.elementId : null}
                      streaming={v.status === 'streaming'}
                    />
                  ) : (
                    <div className="flex h-40 items-center justify-center bg-panel-2 text-ui text-ink-3">
                      {v.status === 'error' ? `Failed: ${v.error}` : 'Generating…'}
                    </div>
                  )}
                </div>
                {v.rationale && <p className="mt-2 text-ui text-ink-3">{v.rationale}</p>}
              </div>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
