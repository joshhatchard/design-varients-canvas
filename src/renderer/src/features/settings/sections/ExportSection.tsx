import type { ExportSettings } from '@shared/types'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Switch } from '../../../components/ui/switch'
import { useSettings } from '../../../state/settings-store'
import { exportFileName } from '../export-naming'
import { SettingsRow, SettingsSection } from '../SettingsRow'

export function ExportSection() {
  const exp = useSettings((s) => s.settings.export)
  const update = useSettings((s) => s.update)
  const set = (patch: Partial<ExportSettings>) =>
    void update((s) => ({ ...s, export: { ...s.export, ...patch } }))

  return (
    <SettingsSection
      title="Export defaults"
      description="What the Export dialog starts with. You can still change it per export."
    >
      <SettingsRow label="Format">
        <SegmentedControl<ExportSettings['format']>
          aria-label="Export format"
          value={exp.format}
          onValueChange={(format) => set({ format })}
          options={[
            { value: 'react-tailwind', label: 'React + Tailwind' },
            { value: 'html', label: 'HTML' },
          ]}
        />
      </SettingsRow>
      <SettingsRow
        label="File names"
        description={
          <>
            A screen called “Landing page” is saved as{' '}
            <code className="font-mono text-ink">
              {exportFileName('Landing page', exp.fileNaming, exp.format)}
            </code>
            .
          </>
        }
      >
        <SegmentedControl<NonNullable<ExportSettings['fileNaming']>>
          aria-label="File names"
          value={exp.fileNaming ?? 'pascal'}
          onValueChange={(fileNaming) => set({ fileNaming })}
          options={[
            { value: 'pascal', label: 'PascalCase' },
            { value: 'kebab', label: 'kebab-case' },
          ]}
        />
      </SettingsRow>
      <SettingsRow
        label="Include design tokens"
        description="Add the theme CSS and a tokens.json so the code keeps your colours, type and spacing."
      >
        {(id) => (
          <Switch
            aria-labelledby={id}
            checked={exp.includeDesignTokens ?? true}
            onCheckedChange={(includeDesignTokens) => set({ includeDesignTokens })}
          />
        )}
      </SettingsRow>
    </SettingsSection>
  )
}
