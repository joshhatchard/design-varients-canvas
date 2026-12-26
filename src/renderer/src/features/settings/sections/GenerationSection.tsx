import type { DevicePreset, InterviewDepth } from '@shared/types'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Select } from '../../../components/ui/select'
import { Slider } from '../../../components/ui/slider'
import { useSettings } from '../../../state/settings-store'
import { useRunTimings } from '../../../state/run-timings'
import { DEVICE_OPTIONS } from '../options'
import { SettingsRow, SettingsSection } from '../SettingsRow'

const VARIANT_LETTERS = 'ABCDEFGH'

export function GenerationSection() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const n = settings.variantCount

  return (
    <>
      <SettingsSection
        title="Variants"
        description="Every page, element and design-system request comes back as this many directions."
      >
        <SettingsRow label="Variants per request" stacked>
          <div className="space-y-3">
            <Slider
              aria-label="Variants per request"
              value={n}
              min={1}
              max={8}
              onValueChange={(variantCount) => void update({ variantCount })}
              showValue
            />
            <div className="flex gap-1.5" aria-hidden>
              {Array.from({ length: n }, (_, i) => (
                <div
                  key={i}
                  className="flex h-10 flex-1 items-end rounded-md border border-line-strong bg-panel-2 p-1.5 text-ui text-ink-3"
                >
                  {VARIANT_LETTERS[i]}
                </div>
              ))}
            </div>
            {n > settings.maxConcurrency && (
              <p className="text-ui-md text-ink-3">
                {settings.maxConcurrency} run at once, so the rest wait their turn. More variants
                use more of your AI plan.
              </p>
            )}
          </div>
        </SettingsRow>
        <SettingsRow
          label="Parallel runs"
          description="How many AI runs go at once. Lower this if your machine or plan struggles."
          stacked
        >
          <Slider
            aria-label="Parallel runs"
            value={settings.maxConcurrency}
            min={1}
            max={8}
            onValueChange={(maxConcurrency) => void update({ maxConcurrency })}
            showValue
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="New screens">
        <SettingsRow
          label="Interview before generating"
          description="How many questions the AI asks about a new project or page before it designs."
        >
          <SegmentedControl<InterviewDepth>
            aria-label="Interview depth"
            value={settings.interviewDepth}
            onValueChange={(interviewDepth) => void update({ interviewDepth })}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'quick', label: 'Quick' },
              { value: 'standard', label: 'Standard' },
              { value: 'deep', label: 'Deep' },
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Default device" description="Frame size for new screens.">
          <Select<DevicePreset>
            aria-label="Default device"
            className="w-56"
            value={settings.defaultDevice}
            onValueChange={(defaultDevice) => void update({ defaultDevice })}
            options={DEVICE_OPTIONS}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection
        title="Speed"
        description="Faster drafts skip the planning step and think less, so variants start sooner. They can be a little less varied."
      >
        <SettingsRow label="Generation speed">
          <SegmentedControl<'quality' | 'fast'>
            aria-label="Generation speed"
            value={settings.generationSpeed ?? 'quality'}
            onValueChange={(generationSpeed) => void update({ generationSpeed })}
            options={[
              { value: 'quality', label: 'Best quality' },
              { value: 'fast', label: 'Faster drafts' },
            ]}
          />
        </SettingsRow>
        <RecentRuns />
      </SettingsSection>
    </>
  )
}

const secs = (ms: number | null) => (ms === null ? 'none' : `${(ms / 1000).toFixed(1)}s`)

/** Where the time went in the last few AI runs on this computer. */
function RecentRuns() {
  const runs = useRunTimings((s) => s.runs)
  if (!runs.length)
    return (
      <p className="text-ui-md text-ink-3">
        Recent runs show here after you generate something: how long each took to start writing and
        to finish.
      </p>
    )
  return (
    <div data-testid="recent-runs" className="space-y-1">
      <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-4 text-ui text-ink-3">
        <span>Run</span>
        <span>Waited</span>
        <span>First code</span>
        <span>Total</span>
      </div>
      {runs.slice(0, 8).map((r) => (
        <div
          key={r.at + (r.purpose ?? '')}
          className="grid grid-cols-[1fr_auto_auto_auto] gap-x-4 text-ui-md text-ink-2"
        >
          <span className="truncate">
            {r.purpose ?? 'run'}
            {r.ok ? '' : ' (failed)'} · {Math.round(r.promptChars / 1000)}k chars in
          </span>
          <span>{secs(r.queuedMs)}</span>
          <span>{secs(r.firstTextMs)}</span>
          <span className="text-ink">{secs(r.totalMs)}</span>
        </div>
      ))}
    </div>
  )
}
