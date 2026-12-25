import { Monitor, Moon, Sun } from 'lucide-react'
import type { ThemePreference } from '@shared/types'
import { Button } from '../../../components/ui/button'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Switch } from '../../../components/ui/switch'
import { useSettings } from '../../../state/settings-store'
import { useUI } from '../../../state/ui-store'
import { SettingsRow, SettingsSection } from '../SettingsRow'

export function GeneralSection() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const ui = settings.ui ?? {}

  return (
    <>
      <SettingsSection title="Appearance">
        <SettingsRow label="Theme" description="System follows your computer's light or dark mode.">
          <SegmentedControl<ThemePreference>
            aria-label="Theme"
            value={settings.theme}
            onValueChange={(theme) => void update({ theme })}
            options={[
              {
                value: 'dark',
                label: (
                  <>
                    <Moon /> Dark
                  </>
                ),
              },
              {
                value: 'light',
                label: (
                  <>
                    <Sun /> Light
                  </>
                ),
              },
              {
                value: 'system',
                label: (
                  <>
                    <Monitor /> System
                  </>
                ),
              },
            ]}
          />
        </SettingsRow>
        <SettingsRow
          label="Dock panels"
          description="Attach the side panels to the window edges instead of floating them over the canvas."
        >
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={!!ui.dockPanels}
              onCheckedChange={(dockPanels) =>
                void update((s) => ({ ...s, ui: { ...s.ui, dockPanels } }))
              }
            />
          )}
        </SettingsRow>
        <SettingsRow
          label="Reduce motion"
          description="Turn off the shimmer and transition animations."
        >
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={!!ui.reduceMotion}
              onCheckedChange={(reduceMotion) =>
                void update((s) => ({ ...s, ui: { ...s.ui, reduceMotion } }))
              }
            />
          )}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Projects">
        <SettingsRow label="Autosave" description="Save changes a moment after you make them.">
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={settings.autosave}
              onCheckedChange={(autosave) => void update({ autosave })}
            />
          )}
        </SettingsRow>
        <SettingsRow
          label="Welcome tour"
          description="Show the first-run setup again next time you open the projects page."
        >
          <Button
            onClick={() => {
              void update({ onboardingCompleted: false })
              useUI.getState().closeSettings()
              useUI.getState().goHome()
            }}
          >
            Show again
          </Button>
        </SettingsRow>
      </SettingsSection>
    </>
  )
}
