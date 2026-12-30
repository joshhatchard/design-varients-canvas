import { contrastRatio } from '@shared/design-system/color'
import { diffTokens, type TokenChange } from '@shared/design-system/diff'
import { ArrowRight, Check, Layers, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, Button, Checkbox, SegmentedControl } from '../../components/ui'
import { cn } from '../../lib/utils'
import { applyProposal, exploreVariants, normalizeForPreview } from './actions'
import { useDsEditor, type Proposal } from './editor-store'
import { ScreenPreview } from './ScreenPreview'
import { usePreviewScreen, usePreviewScreens, useTokenUsage } from './usePreviewScreens'

function aaHolds(t: Proposal['after']): boolean {
  const c = t.colors
  return (
    contrastRatio(c.foreground, c.background) >= 4.5 &&
    contrastRatio(c['primary-foreground'], c.primary) >= 4.5
  )
}

function Value({ change, side }: { change: TokenChange; side: 'before' | 'after' }) {
  const v = change[side]
  if (v === undefined) return <span className="text-ink-3">none</span>
  return (
    <span className="flex min-w-0 items-center gap-1.5 font-mono text-ui-md">
      {change.kind === 'color' && (
        <span
          className="h-3 w-3 shrink-0 rounded-sm border border-line"
          style={{ background: v }}
        />
      )}
      {change.kind === 'length' && (
        <span className="h-3 w-3 shrink-0 border border-ink-3" style={{ borderTopLeftRadius: v }} />
      )}
      <span className={cn('truncate', side === 'before' ? 'text-ink-3' : 'text-ink')}>{v}</span>
    </span>
  )
}

/**
 * Review a change before it reaches every screen: before / after on a real
 * screen, then one row per changed token that can be unticked (frame 2.6).
 */
export function ProposedChange({ proposal }: { proposal: Proposal }) {
  const close = useDsEditor((s) => s.setProposal)
  const screen = usePreviewScreen()
  const pages = usePreviewScreens(0).filter((s) => !s.sample).length
  const usage = useTokenUsage()
  const changes = useMemo(() => diffTokens(proposal.before, proposal.after), [proposal])
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const [mode, setMode] = useState<'split' | 'overlay'>('split')
  const [showAfter, setShowAfter] = useState(true)
  const picked = changes.filter((c) => !unticked.has(c.path))
  const partial = useMemo(
    () =>
      normalizeForPreview(
        proposal.before,
        proposal.after,
        picked.map((c) => c.path),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [proposal, unticked],
  )
  // Ticked colour removals that don't happen because something still uses the colour.
  const kept = new Set(
    picked
      .filter((c) => {
        const [root, name] = c.path.split('.')
        if (c.after !== undefined || (root !== 'colors' && root !== 'darkColors')) return false
        return partial[root]?.[name!] !== undefined
      })
      .map((c) => c.path),
  )
  const applied = picked.length - kept.size
  const applyGuidelines = proposal.guidelines !== undefined && picked.length === changes.length
  const used = (c: TokenChange) => {
    if (!usage) return null
    const key = c.label.replace(/ \(dark\)$/, '')
    if (c.section === 'colors') return usage.colors[key]
    if (c.section === 'radius') return usage.radius[key.split('/')[1]!]
    if (c.section === 'shadows') return usage.shadows[key.split('/')[1]!]
    return null
  }
  const toggle = (path: string) =>
    setUnticked((s) => {
      const n = new Set(s)
      if (n.has(path)) n.delete(path)
      else n.add(path)
      return n
    })
  const previewW = 340

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-[20px] font-semibold text-ink">{proposal.title}</h1>
          <p className="mt-0.5 text-ui-lg text-ink-2">
            {proposal.source} · {changes.length} token {changes.length === 1 ? 'change' : 'changes'}{' '}
            · contrast {aaHolds(partial) ? 'stays AA' : 'drops below AA'}
          </p>
          {proposal.summary && <p className="mt-1 text-ui-md text-ink-3">{proposal.summary}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge tone="ai">Not applied yet</Badge>
          <SegmentedControl
            aria-label="Compare mode"
            size="sm"
            value={mode}
            onValueChange={setMode}
            options={[
              { value: 'split', label: 'Split' },
              { value: 'overlay', label: 'Overlay' },
            ]}
          />
        </div>
      </div>

      {mode === 'split' ? (
        <div className="mt-4 grid grid-cols-2 gap-4">
          {(['Before', 'After'] as const).map((side) => (
            <div key={side}>
              <div className="mb-1.5 flex items-center gap-2 text-ui-md">
                <span
                  className={side === 'After' ? 'font-medium text-brand' : 'font-medium text-ink'}
                >
                  {side}
                </span>
                <span className="text-ink-3">{screen.name}</span>
              </div>
              <ScreenPreview
                html={screen.html}
                tokens={side === 'Before' ? proposal.before : partial}
                width={screen.width}
                height={Math.min(screen.height, screen.width * 0.62)}
                displayWidth={previewW}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4">
          <button
            className="mb-1.5 text-ui-md text-ink-2 hover:text-ink"
            onClick={() => setShowAfter((v) => !v)}
          >
            Showing <strong className="text-ink">{showAfter ? 'after' : 'before'}</strong> · click
            to flip
          </button>
          <ScreenPreview
            html={screen.html}
            tokens={showAfter ? partial : proposal.before}
            width={screen.width}
            height={Math.min(screen.height, screen.width * 0.62)}
            displayWidth={previewW * 2 + 16}
          />
        </div>
      )}

      <section className="mt-4 overflow-hidden rounded-xl border border-line">
        <div className="flex h-10 items-center justify-between border-b border-line bg-panel-2/40 px-3">
          <span className="text-ui-lg text-ink">
            {changes.length} changes{' '}
            <span className="text-ui-md text-ink-3">Untick anything you want to keep</span>
          </span>
          <button
            className="text-ui-md text-ink hover:underline"
            onClick={() => setUnticked(new Set())}
          >
            Select all
          </button>
        </div>
        <div className="max-h-[260px] overflow-y-auto">
          {changes.length === 0 && (
            <div className="p-3 text-ui-md text-ink-3">
              Nothing would change. Your system already matches.
            </div>
          )}
          {changes.map((c) => {
            const on = !unticked.has(c.path)
            const n = used(c)
            return (
              <div
                key={c.path}
                className={cn(
                  'flex h-9 items-center gap-3 border-b border-line px-3 last:border-0',
                  !on && 'opacity-50',
                )}
              >
                <Checkbox
                  checked={on}
                  onCheckedChange={() => toggle(c.path)}
                  aria-label={`Keep change to ${c.label}`}
                />
                <span className="w-44 truncate font-mono text-ui-md text-ink">{c.label}</span>
                <span className="w-32 min-w-0">
                  <Value change={c} side="before" />
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                <span className="min-w-0 flex-1">
                  <Value change={c} side="after" />
                </span>
                {kept.has(c.path) ? (
                  <span className="text-ui text-ink-3">Kept, still in use</span>
                ) : (
                  n != null && <span className="text-ui text-ink-3">used {n}×</span>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {proposal.guidelines && (
        <section className="mb-4 text-ui-md">
          <h2 className="font-medium">Design guidelines</h2>
          <p className="text-ink-2">
            {applyGuidelines
              ? 'The saved guidelines will replace the project’s guidelines.'
              : 'Select every token change to apply the saved guidelines.'}
          </p>
          {proposal.guidelines.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {proposal.guidelines.map((guideline) => (
                <li key={guideline.id}>{guideline.text}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-ink-2">This system has no guidelines.</p>
          )}
        </section>
      )}

      <div className="mt-auto flex items-center gap-2 rounded-xl border border-line bg-panel-2/40 p-3">
        <Layers className="h-4 w-4 text-ink-3" />
        <span className="flex-1 text-ui-md text-ink-2">
          {applied} of {changes.length} changes · {pages || 'no'} {pages === 1 ? 'page' : 'pages'}
        </span>
        <Button variant="ghost" onClick={() => close(null)}>
          Discard
        </Button>
        {proposal.prompt !== undefined && (
          <Button
            variant="outline"
            onClick={() => {
              void exploreVariants(proposal.prompt!, proposal.section)
              close(null)
              useDsEditor.getState().setTab(proposal.section ?? 'overview', 'variants')
            }}
          >
            <Sparkles className="h-3 w-3" /> Make variants instead
          </Button>
        )}
        <Button
          variant="primary"
          disabled={!applied && !applyGuidelines}
          onClick={() =>
            applyProposal(
              proposal,
              picked.map((c) => c.path),
            )
          }
        >
          <Check className="h-3 w-3" /> Apply to all {pages > 1 ? `${pages} pages` : 'screens'}
        </Button>
      </div>
    </div>
  )
}
