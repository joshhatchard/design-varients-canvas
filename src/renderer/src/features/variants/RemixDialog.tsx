import { Shuffle, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { getElementHtml } from '@shared/html/element-ids'
import type { RemixPick, Screen, VariantGroup, VariantId } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { remixVariants } from '../../state/generation'
import { listSections } from './mix'
import { groupVariants, variantLetter } from './model'
import { LetterChip } from './parts'
import { ScaledFrame } from './ScaledFrame'
import { useVariantUI } from './variant-ui'

const THUMB_W = 160
const THUMB_H = 100
const WHOLE = 'Overall look'

/**
 * Remix: pick the parts you like in two or more options, or say it in your own
 * words, and the AI makes a new set of options built from them. (Mix, by
 * contrast, places the exact sections on one page.)
 */
export function RemixDialog() {
  const remix = useVariantUI((s) => s.remix)
  const screen = useProject((s) =>
    remix ? s.project?.screens.find((x) => x.id === remix.screenId) : undefined,
  )
  const group = screen?.variantGroups.find((g) => g.id === remix?.groupId)
  if (!screen || !group) return null
  return <RemixBody key={group.id} screen={screen} group={group} />
}

function RemixBody({ screen, group }: { screen: Screen; group: VariantGroup }) {
  const close = useVariantUI((s) => s.closeRemix)
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const elementId = group.scope.kind === 'element' ? group.scope.elementId : null
  const rows = useMemo(
    () =>
      groupVariants(screen, group).flatMap((v, i) => {
        if (v.status !== 'ready') return []
        const html = elementId ? (getElementHtml(v.html, elementId) ?? '') : v.html
        const names = listSections(html).map((s) => s.name)
        return [{ v, letter: variantLetter(i), parts: [...new Set([WHOLE, ...names])] }]
      }),
    [screen, group, elementId],
  )
  const [liked, setLiked] = useState<Partial<Record<VariantId, string[]>>>({})
  const [notes, setNotes] = useState<Partial<Record<VariantId, string>>>({})

  const picks: RemixPick[] = rows.flatMap(({ v }) => {
    const keep = [...(liked[v.id] ?? []), notes[v.id]?.trim()].filter(Boolean).join(', ')
    return keep ? [{ variantId: v.id, keep }] : []
  })
  const toggle = (id: VariantId, part: string) =>
    setLiked((l) => {
      const now = l[id] ?? []
      return { ...l, [id]: now.includes(part) ? now.filter((p) => p !== part) : [...now, part] }
    })
  const create = () => {
    void remixVariants(screen.id, group.id, picks)
    close()
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onPointerDown={close}
      onKeyDown={(e) => {
        // Keep keys inside the dialog: no canvas shortcuts (Delete!) behind it.
        if (e.key === 'Escape') close()
        e.stopPropagation()
      }}
    >
      <div
        role="dialog"
        aria-label="Remix variants"
        data-testid="remix-dialog"
        className="flex max-h-[85vh] w-[640px] max-w-[calc(100vw-32px)] flex-col rounded-2xl bg-[var(--color-overlay,var(--color-panel))] shadow-[var(--shadow-pop)]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
          <Shuffle className="h-4 w-4 text-ink-2" />
          <span className="text-ui-lg font-medium text-ink">Remix</span>
          <span className="truncate text-ui-lg text-ink-3">· {screen.name}</span>
          <button
            className="ml-auto flex h-6 w-6 items-center justify-center rounded text-ink-3 hover:bg-panel-hover hover:text-ink"
            aria-label="Close remix"
            onClick={close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <p className="text-ui-md text-ink-2">
            Choose what you like in at least two options. The AI makes new ones built from those
            parts.
          </p>
          {rows.map(({ v, letter, parts }, i) => (
            <div key={v.id} className="flex gap-4">
              <div className="shrink-0 self-start overflow-hidden rounded-md border border-line-strong">
                <ScaledFrame
                  frameId={`${screen.id}:${v.id}:remix`}
                  html={v.html}
                  tokens={tokens}
                  frameWidth={screen.frame.width}
                  frameHeight={screen.frame.height}
                  width={THUMB_W}
                  cropHeight={THUMB_H}
                  highlightId={elementId}
                  scrollToId={elementId}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2 text-ui-lg text-ink">
                  <LetterChip letter={letter} active={picks.some((p) => p.variantId === v.id)} />
                  <span className="truncate">{v.label}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {parts.map((part) => {
                    const on = !!liked[v.id]?.includes(part)
                    return (
                      <button
                        key={part}
                        type="button"
                        aria-label={`${part} from ${letter}`}
                        aria-pressed={on}
                        className={cn(
                          'max-w-full truncate rounded-md px-2 py-1 text-ui',
                          on
                            ? 'bg-brand text-white'
                            : 'bg-panel-2 text-ink-2 hover:bg-panel-hover hover:text-ink',
                        )}
                        onClick={() => toggle(v.id, part)}
                      >
                        {part}
                      </button>
                    )
                  })}
                </div>
                <Input
                  inputSize="sm"
                  autoFocus={i === 0}
                  aria-label={`What you like about ${letter}`}
                  placeholder="Or say what you like"
                  value={notes[v.id] ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [v.id]: e.target.value }))}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-4 py-3">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" disabled={picks.length < 2} onClick={create}>
            <Shuffle className="h-3.5 w-3.5" /> Create remixes
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
