import { changedSections, SECTION_LABELS } from '@shared/design-system/normalize'
import type { DesignSystemVariantGroup, TokenSection } from '@shared/types'
import { Check, Eye, Loader2, Sparkles, Wand2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { emit } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import {
  applyCandidate,
  changeByPrompt,
  dismissGroup,
  exploreVariants,
  previewTokensFor,
} from './actions'
import { useDsEditor } from './editor-store'
import { ScreenPreview } from './ScreenPreview'
import { usePreviewScreens } from './usePreviewScreens'

const SUGGESTIONS: Record<TokenSection | 'all', string[]> = {
  all: ['Warmer and friendlier', 'More premium', 'Bolder, higher contrast', 'Calm and minimal'],
  colors: ['Warmer palette', 'Dark mode first', 'More vibrant accent', 'Muted, earthy'],
  typography: [
    'Serif headlines',
    'More geometric',
    'Bigger, bolder scale',
    'Tighter and technical',
  ],
  spacing: ['More breathing room', 'Denser, data-heavy'],
  radius: ['Sharper', 'Rounder, friendlier', 'Pill buttons'],
  shadows: ['Flatter', 'Soft and floaty', 'Hard offset shadows'],
  components: ['Pill buttons', 'Outlined cards', 'Bigger inputs'],
}

/**
 * Prompt box + variants for one scope (whole system or one section): "Change"
 * edits the system directly, "N options" makes candidates. Candidates preview
 * on real screens and can be previewed large or applied.
 */
export function VariantsBlock({
  section,
  compact = false,
}: {
  section?: TokenSection
  /** Sidebar mode: one small preview per candidate. */
  compact?: boolean
}) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const count = useSettings((s) => s.settings.variantCount)
  const groups = useProject((s) => s.project?.designSystem.variantGroups)
  const scoped = (groups ?? []).filter(
    (g) =>
      (g.status === 'generating' || g.status === 'open' || g.status === 'error') &&
      (section
        ? g.scope.kind === 'section' && g.scope.section === section
        : g.scope.kind === 'all'),
  )
  const label = section ? SECTION_LABELS[section].toLowerCase() : 'whole system'

  const change = async () => {
    setBusy(true)
    try {
      const summary = await changeByPrompt(prompt, section)
      emit({ type: 'toast', level: 'success', message: summary })
      setPrompt('')
    } catch (e) {
      emit({ type: 'toast', level: 'error', message: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex gap-1.5">
        <Input
          aria-label={`Describe a change to the ${label}`}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) =>
            e.key === 'Enter' && prompt.trim() && void exploreVariants(prompt, section)
          }
          placeholder={section ? `Change the ${label}…` : 'e.g. warmer, more premium'}
        />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <Button size="sm" variant="primary" onClick={() => void exploreVariants(prompt, section)}>
          <Sparkles className="h-3 w-3" /> {count} options
        </Button>
        <Button size="sm" disabled={!prompt.trim() || busy} onClick={() => void change()}>
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />} Just
          change it
        </Button>
      </div>
      {!prompt && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {SUGGESTIONS[section ?? 'all'].map((s) => (
            <button
              key={s}
              onClick={() => setPrompt(s)}
              className="rounded-full bg-[#a78bfa]/15 px-2 py-0.5 text-ui text-[#c4b5fd] hover:bg-[#a78bfa]/25"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {scoped
        .slice()
        .reverse()
        .map((g) => (
          <CandidateGroup key={g.id} group={g} compact={compact} />
        ))}
    </div>
  )
}

function CandidateGroup({ group, compact }: { group: DesignSystemVariantGroup; compact: boolean }) {
  const screens = usePreviewScreens(compact ? 1 : 2)
  const current = useProject((s) => s.project?.designSystem.tokens)
  const preview = useDsEditor((s) => s.previewDraft)
  const shown = screens.slice(0, compact ? 1 : 2)
  const width = compact ? 300 : 230
  const candidates = useMemo(
    () => group.candidates.map((c) => ({ ...c, safe: previewTokensFor(c.tokens) })),
    [group.candidates],
  )
  return (
    <section className="mt-3 rounded-lg border border-line p-2">
      <div className="mb-2 flex items-center justify-between text-ui text-ink-2">
        <span className="truncate">
          {group.scope.kind === 'all' ? 'System' : SECTION_LABELS[group.scope.section]} options
          {group.prompt && <span className="text-ink-3"> · {group.prompt}</span>}
        </span>
        {group.status === 'generating' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#a78bfa]" aria-label="Generating" />
        ) : (
          <button
            aria-label="Dismiss options"
            className="text-ink-3 hover:text-ink"
            onClick={() => dismissGroup(group.id)}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {group.status === 'error' && (
        <div className="text-ui text-danger">{group.error ?? 'Generation failed'}</div>
      )}
      <div className={cn('gap-2', compact ? 'space-y-2' : 'flex overflow-x-auto pb-1')}>
        {candidates.map((c, i) => (
          <div
            key={c.id}
            className={cn('shrink-0 rounded-md bg-panel-2 p-2', !compact && 'w-[248px]')}
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-ui text-ink-3">{String.fromCharCode(65 + i)}</span>
              <span className="flex-1 truncate text-ui-md font-medium text-ink">{c.label}</span>
            </div>
            {c.rationale && (
              <div className="mt-0.5 line-clamp-2 text-ui text-ink-3">{c.rationale}</div>
            )}
            {current && (
              <div className="mt-0.5 text-ui text-ink-3">
                Changes:{' '}
                {changedSections(current, c.safe)
                  .map((s) => SECTION_LABELS[s])
                  .join(', ') || 'nothing'}
              </div>
            )}
            <div className="mt-2 space-y-1.5">
              {shown.map((s) => (
                <ScreenPreview
                  key={s.id}
                  html={s.html}
                  tokens={c.safe}
                  width={s.width}
                  height={Math.min(s.height, s.width * 0.75)}
                  displayWidth={width}
                />
              ))}
            </div>
            <div className="mt-2 flex gap-1">
              <Button
                size="sm"
                variant="primary"
                className="flex-1"
                onClick={() => applyCandidate(group.id, c.id)}
              >
                <Check className="h-3 w-3" /> Apply
              </Button>
              <Button
                size="sm"
                aria-label={`Preview ${c.label}`}
                onClick={() => {
                  preview({
                    label: c.label,
                    tokens: c.safe,
                    apply: () => applyCandidate(group.id, c.id),
                  })
                  if (compact)
                    useUI
                      .getState()
                      .openDesignSystem(
                        group.scope.kind === 'section' ? group.scope.section : undefined,
                      )
                }}
              >
                <Eye className="h-3 w-3" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
