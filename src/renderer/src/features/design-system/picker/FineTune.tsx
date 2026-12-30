import { useCallback, useMemo, useState } from 'react'
import { ChevronDown, RotateCcw } from 'lucide-react'
import { PREVIEW_DASHBOARD, PREVIEW_SAMPLES } from '@shared/design-system/preview-samples'
import { accentOf, appearanceOf, type Appearance } from '@shared/design-system/tune'
import type { DesignTokens, Project } from '@shared/types'
import { Button } from '../../../components/ui/button'
import { SegmentedControl } from '../../../components/ui/segmented'
import { emit } from '../../../lib/event-bus'
import { cn } from '../../../lib/utils'
import { getBridge } from '../../../platform'
import { projectFromDesignSystem } from '../../home/project-actions'
import { saveToLibrary } from '../library'
import { AdvancedTokens } from './AdvancedTokens'
import { FlowHeader } from './FlowHeader'
import { usePicker, type TuneDraft } from './picker-store'
import { createNewSystem, saveExistingSystem } from './save'
import { SystemPreview } from './SystemPreview'
import { TuneControls } from './TuneControls'

const SECOND = PREVIEW_SAMPLES.filter((s) => s.id !== 'dashboard')
type SecondId = (typeof SECOND)[number]['id']

/**
 * Step 2 (and where existing systems open): a big live preview beside a few
 * human controls. Every change re-renders the previews instantly. The full
 * token editor is one click away under "Advanced".
 */
export function FineTune({
  onSaved,
  onStartProject,
}: {
  /** After a save: refresh home's lists. */
  onSaved(): void
  /** Open the new project on the canvas. */
  onStartProject(p: Project): void
}) {
  const draft = usePicker((s) => s.draft)
  if (!draft) return null
  return <FineTuneView draft={draft} onSaved={onSaved} onStartProject={onStartProject} />
}

function FineTuneView({
  draft,
  onSaved,
  onStartProject,
}: {
  draft: TuneDraft
  onSaved(): void
  onStartProject(p: Project): void
}) {
  const { updateDraft, rename, resetDraft, back, close } = usePicker.getState()
  const [appearance, setAppearance] = useState<Appearance>(() => appearanceOf(draft.original))
  const [second, setSecond] = useState<SecondId>('landing')
  const [advanced, setAdvanced] = useState(false)
  const [saving, setSaving] = useState(false)
  const ownAccent = useMemo(() => accentOf(draft.original), [draft.original])
  const changed = useMemo(
    () => JSON.stringify(draft.tokens) !== JSON.stringify(draft.original),
    [draft.tokens, draft.original],
  )
  const isNew = draft.origin.kind === 'new'
  const onPatch = useCallback(
    (edit: (t: DesignTokens) => void) =>
      updateDraft((t) => {
        edit(t)
        return t
      }),
    [updateDraft],
  )

  const run = async (what: 'save' | 'save-new' | 'start') => {
    if (saving) return
    setSaving(true)
    try {
      const name = draft.name.trim() || 'Untitled system'
      if (what === 'save' && draft.origin.kind === 'existing') {
        const n = await saveExistingSystem({
          projectIds: draft.origin.projectIds,
          name: name === draft.originalName ? '' : name,
          tokens: draft.tokens,
        })
        emit({
          type: 'toast',
          level: 'success',
          message: `Saved “${name}” to ${n} ${n === 1 ? 'project' : 'projects'}.`,
        })
        onSaved()
        close()
        return
      }
      const system =
        draft.origin.kind === 'library'
          ? { ...draft.origin.system, name, tokens: draft.tokens }
          : createNewSystem({
              name,
              tokens: draft.tokens,
              brief: draft.origin.brief,
              guidelines: draft.origin.kind === 'existing' ? draft.origin.guidelines : undefined,
            })
      if (what === 'start') {
        const p = projectFromDesignSystem(system, name)
        await getBridge().projects.save(p)
        if (isNew) {
          try {
            await saveToLibrary(system)
          } catch {
            emit({
              type: 'toast',
              level: 'error',
              message: 'Project created. The design system could not be saved to the library.',
            })
          }
        }
        onStartProject(p)
      } else {
        await saveToLibrary(
          system,
          draft.origin.kind === 'library' && what === 'save' ? system.id : undefined,
        )
        emit({ type: 'toast', level: 'success', message: `Saved “${name}” to the library.` })
      }
      onSaved()
      close()
    } catch (e) {
      emit({
        type: 'toast',
        level: 'error',
        message: `Couldn't save: ${e instanceof Error ? e.message : String(e)}`,
      })
    } finally {
      setSaving(false)
    }
  }

  const secondSample = SECOND.find((s) => s.id === second)!

  return (
    <div>
      <FlowHeader
        onBack={back}
        backLabel={isNew ? 'Options' : 'Design systems'}
        title={
          <input
            aria-label="Design system name"
            value={draft.name}
            onChange={(e) => rename(e.target.value)}
            className="h-8 w-full max-w-[320px] rounded-md border border-transparent bg-transparent px-2 text-ui-lg font-medium text-ink hover:border-line-strong focus:border-brand focus:outline-none"
          />
        }
        actions={
          <>
            {changed && (
              <Button variant="ghost" onClick={resetDraft}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
            )}
            {draft.origin.kind !== 'existing' && (
              <Button disabled={saving} onClick={() => void run('start')}>
                {isNew ? 'Save and start a project' : 'Start a project'}
              </Button>
            )}
            {!isNew && (
              <Button disabled={saving} onClick={() => void run('save-new')}>
                Save as new system
              </Button>
            )}
            <Button
              variant="primary"
              disabled={saving}
              onClick={() => void run('save')}
              data-testid="save-design-system"
            >
              {isNew ? 'Save design system' : 'Save changes'}
            </Button>
          </>
        }
      />

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)_280px] items-start gap-10">
        <div className="flex min-w-0 flex-col gap-8">
          <figure className="m-0">
            <SystemPreview
              tokens={draft.tokens}
              sample={PREVIEW_DASHBOARD}
              appearance={appearance}
              label={`${draft.name} dashboard preview`}
              fallbackWidth={720}
              className="rounded-xl border border-line shadow-panel"
            />
          </figure>
          <figure className="m-0">
            <div className="mb-3 flex items-center justify-between">
              <figcaption className="text-ui-md text-ink-3">Also on</figcaption>
              <SegmentedControl<SecondId>
                aria-label="Second preview"
                size="sm"
                value={second}
                onValueChange={setSecond}
                options={SECOND.map((s) => ({ value: s.id, label: s.label }))}
              />
            </div>
            <SystemPreview
              tokens={draft.tokens}
              sample={secondSample}
              appearance={appearance}
              label={`${draft.name} ${secondSample.label.toLowerCase()} preview`}
              fallbackWidth={720}
              className="rounded-xl border border-line shadow-panel"
            />
          </figure>
        </div>

        <aside aria-label="Fine-tune" className="sticky top-6">
          <TuneControls
            tokens={draft.tokens}
            ownAccent={ownAccent}
            appearance={appearance}
            onChange={updateDraft}
            onAppearance={setAppearance}
          />
          <p className="mt-8 text-ui-md text-ink-3">
            {draft.origin.kind === 'existing'
              ? 'Saving updates every project that uses this system.'
              : 'Saved systems are available in the library.'}
          </p>
        </aside>
      </div>

      <section className="mt-12 border-t border-line pt-6">
        <button
          type="button"
          aria-expanded={advanced}
          onClick={() => setAdvanced((v) => !v)}
          className="flex items-center gap-2 text-ui-lg font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
        >
          <ChevronDown
            className={cn('h-4 w-4 transition-transform', !advanced && '-rotate-90')}
            aria-hidden
          />
          Advanced
          <span className="font-normal text-ink-3">
            Every colour, type size, shadow and component
          </span>
        </button>
        {advanced && (
          <div className="mt-6">
            <AdvancedTokens tokens={draft.tokens} onPatch={onPatch} />
          </div>
        )}
      </section>
    </div>
  )
}
