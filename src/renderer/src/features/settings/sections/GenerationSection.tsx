import type { DevicePreset, InterviewDepth } from '@shared/types'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Select } from '../../../components/ui/select'
import { Slider } from '../../../components/ui/slider'
import { useSettings } from '../../../state/settings-store'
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
    </>
  )
}
