import { ArrowDown, ArrowUp, Blend, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Screen, VariantId } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Checkbox } from '../../components/ui/checkbox'
import { Select } from '../../components/ui/select'
import { useProject } from '../../state/project-store'
import { mixVariants, type MixPick } from '../../state/generation'
import { listSections, mixSections, type Section } from './mix'
import { variantLetter } from './model'
import { LetterChip } from './parts'
import { ScaledFrame } from './ScaledFrame'
import { useVariantUI, type MixState } from './variant-ui'

const PREVIEW_W = 300

/**
 * Mix: build a page from sections of several versions. It starts as option A
 * in full; swap any section for another version's (hero from A, pricing from
 * B), add, remove or reorder sections, and watch the preview. "Create mix"
 * makes it the screen's current version.
 */
export function MixDialog() {
  const mix = useVariantUI((s) => s.mix)
  const screen = useProject((s) =>
    mix ? s.project?.screens.find((x) => x.id === mix.screenId) : undefined,
  )
  if (!mix || !screen) return null
  return <MixBody key={mix.variantIds.join(',')} mix={mix} screen={screen} />
}

const key = (p: MixPick) => `${p.variantId}:${p.index}`

function MixBody({ mix, screen }: { mix: MixState; screen: Screen }) {
  const close = useVariantUI((s) => s.closeMix)
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const letters = useMemo(() => {
    const out: Partial<Record<VariantId, string>> = {}
    mix.variantIds.forEach((id, i) => (out[id] = variantLetter(i)))
    return out
  }, [mix.variantIds])
  const sources = useMemo(
    () =>
      mix.variantIds
        .map((id) => screen.variants.find((v) => v.id === id))
        .filter((v) => v?.status === 'ready')
        .map((v) => ({ v: v!, sections: listSections(v!.html) })),
    [mix.variantIds, screen.variants],
  )
  const options = sources.flatMap(({ v, sections }) =>
    sections.map((s) => ({
      value: key({ variantId: v.id, index: s.index }),
      label: `${letters[v.id]} · ${s.name}`,
    })),
  )
  const sectionOf = (p: MixPick): Section | undefined =>
    sources.find((x) => x.v.id === p.variantId)?.sections[p.index]
  const parse = (value: string): MixPick => {
    const at = value.lastIndexOf(':')
    return { variantId: value.slice(0, at) as VariantId, index: Number(value.slice(at + 1)) }
  }

  const first = sources[0]
  const [picks, setPicks] = useState<MixPick[]>(() =>
    first ? first.sections.map((s) => ({ variantId: first.v.id, index: s.index })) : [],
  )
  const [smooth, setSmooth] = useState(false)
  const [adding, setAdding] = useState(options[0]?.value ?? '')

  const preview = useMemo(() => {
    const base = picks[0] && sources.find((x) => x.v.id === picks[0]!.variantId)?.v
    if (!base) return ''
    try {
      return mixSections(
        base.html,
        picks.map((p) => sectionOf(p)?.html ?? ''),
      )
    } catch {
      return ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks, sources])

  const move = (i: number, d: -1 | 1) =>
    setPicks((ps) => {
      const j = i + d
      if (j < 0 || j >= ps.length) return ps
      const next = [...ps]
      ;[next[i], next[j]] = [next[j]!, next[i]!]
      return next
    })
  const create = () => {
    void mixVariants(screen.id, picks, { groupId: mix.groupId, smooth, letters })
    close()
  }
  const changed =
    picks.some((p) => p.variantId !== first?.v.id) || picks.length !== first?.sections.length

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
        aria-label="Mix variants"
        data-testid="mix-dialog"
        className="flex max-h-[85vh] w-[820px] max-w-[calc(100vw-32px)] flex-col rounded-2xl bg-[var(--color-overlay,var(--color-panel))] shadow-[var(--shadow-pop)]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
          <Blend className="h-4 w-4 text-ink-2" />
          <span className="text-ui-lg font-medium text-ink">Mix</span>
          <span className="truncate text-ui-lg text-ink-3">· {screen.name}</span>
          <button
            className="ml-auto flex h-6 w-6 items-center justify-center rounded text-ink-3 hover:bg-panel-hover hover:text-ink"
            aria-label="Close mix"
            onClick={close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 gap-4 overflow-hidden p-4">
          <div className="min-w-0 flex-1 overflow-y-auto">
            <p className="mb-3 text-ui-md text-ink-2">
              Start from {(first && letters[first.v.id]) ?? 'A'} and swap in sections from the other
              options.
            </p>
            <ol className="space-y-1.5" data-testid="mix-picks">
              {picks.map((p, i) => (
                <li key={`${i}:${key(p)}`} className="flex items-center gap-2">
                  <LetterChip letter={letters[p.variantId] ?? '·'} active />
                  <Select
                    aria-label={`Section ${i + 1}`}
                    className="min-w-0 flex-1"
                    selectSize="sm"
                    value={key(p)}
                    options={options}
                    onValueChange={(value) =>
                      setPicks((ps) => ps.map((x, j) => (j === i ? parse(value) : x)))
                    }
                  />
                  <IconBtn label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn
                    label="Move down"
                    disabled={i === picks.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn
                    label="Remove section"
                    disabled={picks.length === 1}
                    onClick={() => setPicks((ps) => ps.filter((_, j) => j !== i))}
                  >
                    <X className="h-3.5 w-3.5" />
                  </IconBtn>
                </li>
              ))}
            </ol>
            {options.length > 0 && (
              <div className="mt-3 flex items-center gap-2">
                <Select
                  aria-label="Section to add"
                  className="min-w-0 flex-1"
                  selectSize="sm"
                  value={adding}
                  options={options}
                  onValueChange={setAdding}
                />
                <Button
                  size="sm"
                  onClick={() => adding && setPicks((ps) => [...ps, parse(adding)])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add section
                </Button>
              </div>
            )}
            <Checkbox
              className="mt-4"
              checked={smooth}
              onCheckedChange={setSmooth}
              label="Smooth it out with AI"
              description="One quick edit to even out spacing and styling between the borrowed sections."
            />
          </div>
          <div className="shrink-0" style={{ width: PREVIEW_W }}>
            <div className="mb-2 text-ui text-ink-3">Preview</div>
            <div className="max-h-[56vh] overflow-y-auto rounded-[4px] shadow-[var(--shadow-frame)]">
              {preview ? (
                <ScaledFrame
                  frameId={`${screen.id}:mix`}
                  html={preview}
                  tokens={tokens}
                  frameWidth={screen.frame.width}
                  frameHeight={screen.frame.height}
                  width={PREVIEW_W}
                />
              ) : (
                <div className="flex h-40 items-center justify-center bg-panel-2 text-ui text-ink-3">
                  Nothing to preview
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-4 py-3">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!picks.length || !preview} onClick={create}>
            <Blend className="h-3.5 w-3.5" /> {changed ? 'Create mix' : 'Use as is'}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function IconBtn({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-3 hover:bg-panel-hover hover:text-ink disabled:opacity-30"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
