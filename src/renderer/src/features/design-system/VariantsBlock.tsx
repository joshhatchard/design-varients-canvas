import { contrastRatio } from '@shared/design-system/color'
import { changedSections, SECTION_LABELS } from '@shared/design-system/normalize'
import type { DesignSystemVariantGroup, DesignTokens, TokenSection } from '@shared/types'
import {
  Check,
  CheckCircle2,
  Columns2,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, Chip, Input } from '../../components/ui'
import { emit } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import {
  applyCandidate,
  candidateProposal,
  dismissGroup,
  exploreVariants,
  previewTokensFor,
  proposeChange,
  regenerateGroup,
  showProposal,
} from './actions'
import { openEditor } from './editor-store'
import { ScreenPreview } from './ScreenPreview'
import { usePreviewScreen, useTokenUsage } from './usePreviewScreens'

const SUGGESTIONS: Record<TokenSection | 'all', string[]> = {
  all: ['Warmer', 'More premium', 'Higher contrast', 'Calm and minimal'],
  colors: ['Warmer', 'Higher contrast', 'Softer', 'More playful'],
  typography: ['Serif headlines', 'More geometric', 'Bigger scale', 'Tighter, technical'],
  spacing: ['More breathing room', 'Denser'],
  radius: ['Sharper', 'Rounder', 'Pill buttons'],
  shadows: ['Flatter', 'Soft and floaty', 'Hard offset'],
  components: ['Pill buttons', 'Outlined cards', 'Bigger inputs'],
}

const CHIPS: { key: string; label: string }[] = [
  { key: 'primary', label: 'primary' },
  { key: 'foreground', label: 'ink' },
  { key: 'background', label: 'canvas' },
  { key: 'border', label: 'line' },
  { key: 'muted-foreground', label: 'mid' },
  { key: 'accent', label: 'accent' },
]
const RAMP = [
  'background',
  'surface',
  'muted',
  'secondary',
  'border',
  'accent',
  'primary',
  'ring',
  'muted-foreground',
  'foreground',
]

/**
 * Prompt box plus option cards for one scope, the whole system or a section
 * (frame 2.2). "N options" makes candidates; "Review a change" asks for one
 * change and opens it as a proposal to check before applying.
 */
export function VariantsBlock({
  section,
  compact = false,
}: {
  section?: TokenSection
  /** Sidebar mode: cards stack, one small preview each. */
  compact?: boolean
}) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const count = useSettings((s) => s.settings.variantCount)
  const groups = useProject((s) => s.project?.designSystem.variantGroups)
  const usage = useTokenUsage()
  const scoped = (groups ?? []).filter(
    (g) =>
      (g.status === 'generating' || g.status === 'open' || g.status === 'error') &&
      (section
        ? g.scope.kind === 'section' && g.scope.section === section
        : g.scope.kind === 'all'),
  )
  const label = section ? SECTION_LABELS[section].toLowerCase() : 'system'
  const latest = scoped.at(-1)

  const review = async () => {
    setBusy(true)
    try {
      showProposal(await proposeChange(prompt, section))
      setPrompt('')
      if (compact) openEditor(section ?? 'overview')
    } catch (e) {
      emit({ type: 'toast', level: 'error', message: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }
  const explore = () => void exploreVariants(prompt, section)

  return (
    <div>
      <div className={cn(!compact && 'rounded-xl border border-line bg-panel-2/30 p-3')}>
        {!compact && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-ui-lg text-ink">
              <Sparkles className="h-4 w-4 shrink-0 text-violet-400" />
              <span className="truncate">
                Make {count} {label} variants{latest?.prompt ? ` · ${latest.prompt}` : ''}
              </span>
            </div>
            {latest && latest.status !== 'generating' && (
              <Button size="sm" variant="outline" onClick={() => regenerateGroup(latest.id)}>
                <RefreshCw className="h-3 w-3" /> Regenerate
              </Button>
            )}
          </div>
        )}
        <Input
          aria-label={`Describe a change to the ${label}`}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && explore()}
          placeholder={section ? `Describe a ${label} direction…` : 'e.g. warmer, more premium'}
        />
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {SUGGESTIONS[section ?? 'all'].map((s) => (
            <Chip key={s} tone="ai" onClick={() => setPrompt(s)}>
              <Sparkles /> {s}
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="primary" onClick={explore}>
            <Sparkles className="h-3 w-3" /> {count} options
          </Button>
          <Button size="sm" disabled={!prompt.trim() || busy} onClick={() => void review()}>
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}{' '}
            Review a change
          </Button>
          {!compact && usage && usage.pages > 0 && (
            <span className="ml-auto flex items-center gap-1 text-ui text-ink-3">
              <Info className="h-3 w-3" /> Applies to {usage.pages}{' '}
              {usage.pages === 1 ? 'page' : 'pages'} · {usage.layers} layers
            </span>
          )}
        </div>
      </div>
      {scoped
        .slice()
        .reverse()
        .map((g) => (
          <CandidateGroup key={g.id} group={g} compact={compact} />
        ))}
    </div>
  )
}

function contrastLine(t: DesignTokens) {
  const body = contrastRatio(t.colors.foreground, t.colors.background)
  const button = contrastRatio(t.colors['primary-foreground'], t.colors.primary)
  return { body, button, ok: body >= 4.5 && button >= 4.5 }
}

function CandidateGroup({
  group,
  compact,
}: {
  group: DesignSystemVariantGroup
  compact: boolean
}) {
  const screen = usePreviewScreen()
  const current = useProject((s) => s.project?.designSystem.tokens)
  const candidates = useMemo(
    () => group.candidates.map((c) => ({ ...c, safe: previewTokensFor(c.tokens) })),
    [group.candidates],
  )
  const width = compact ? 300 : 224
  const scopeSection = group.scope.kind === 'section' ? group.scope.section : undefined

  return (
    <section className="mt-3">
      <div className="mb-2 flex items-center justify-between text-ui text-ink-3">
        <span className="truncate">
          {scopeSection ? SECTION_LABELS[scopeSection] : 'System'} options
          {group.prompt && ` · ${group.prompt}`}
        </span>
        {group.status === 'generating' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" aria-label="Generating" />
        ) : (
          <button
            aria-label="Dismiss options"
            className="hover:text-ink"
            onClick={() => dismissGroup(group.id)}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {group.status === 'error' && (
        <div className="text-ui text-danger">{group.error ?? 'Generation failed'}</div>
      )}
      <div
        className={cn(
          'gap-3',
          compact ? 'space-y-2' : 'grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))]',
        )}
      >
        {candidates.map((c, i) => {
          const letter = String.fromCharCode(65 + i)
          const same = current ? changedSections(current, c.safe).length === 0 : false
          const cl = contrastLine(c.safe)
          return (
            <article
              key={c.id}
              className="flex flex-col rounded-xl border border-line bg-panel p-3 hover:border-brand/60"
            >
              <div className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-panel-2 font-mono text-ui text-ink-2">
                  {letter}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-ui-lg font-medium text-ink">
                    {same ? `Current: ${c.label}` : c.label}
                  </div>
                  {c.rationale && (
                    <div className="line-clamp-2 text-ui text-ink-3">{c.rationale}</div>
                  )}
                </div>
              </div>
              <div className="mt-2.5 flex gap-0.5">
                {RAMP.map((k) => (
                  <span
                    key={k}
                    className="h-5 flex-1 rounded-[3px] border border-white/5"
                    style={{ background: c.safe.colors[k] }}
                  />
                ))}
              </div>
              {!compact && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {CHIPS.map((chip) => (
                    <span
                      key={chip.key}
                      className="inline-flex items-center gap-1 rounded bg-panel-2 px-1.5 py-0.5 text-ui text-ink-2"
                    >
                      <span
                        className="h-2 w-2 rounded-sm"
                        style={{ background: c.safe.colors[chip.key] }}
                      />
                      {chip.label}
                    </span>
                  ))}
                </div>
              )}
              <ScreenPreview
                className="mt-2.5"
                html={screen.html}
                tokens={c.safe}
                width={screen.width}
                height={Math.min(screen.height, screen.width * 0.7)}
                displayWidth={width}
              />
              <div
                className={cn(
                  'mt-2 flex items-center gap-1.5 text-ui',
                  cl.ok ? 'text-ink-2' : 'text-danger',
                )}
              >
                <CheckCircle2 className={cn('h-3.5 w-3.5', cl.ok ? 'text-ok' : 'text-danger')} />
                Body {cl.body.toFixed(1)}:1 · Button {cl.button.toFixed(1)}:1
              </div>
              <div className="mt-2.5 flex items-center gap-1">
                <Button
                  variant={same ? 'outline' : 'primary'}
                  className="flex-1"
                  onClick={() => (same ? dismissGroup(group.id) : applyCandidate(group.id, c.id))}
                >
                  {same ? (
                    'Keep'
                  ) : (
                    <>
                      <Check className="h-3 w-3" /> Use {letter}
                    </>
                  )}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`More like ${letter}`}
                  title="New options like this one"
                  onClick={() =>
                    void exploreVariants(
                      `More like "${c.label}"${c.rationale ? `: ${c.rationale}` : ''}`,
                      scopeSection,
                    )
                  }
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Compare ${c.label} on page`}
                  title="Compare on page"
                  onClick={() => {
                    const p = candidateProposal(group.id, c.id)
                    if (!p) return
                    showProposal(p)
                    if (compact) openEditor(scopeSection ?? 'overview')
                  }}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
