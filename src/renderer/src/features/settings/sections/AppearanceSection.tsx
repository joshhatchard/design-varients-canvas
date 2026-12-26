import { Check } from 'lucide-react'
import type { AccentColor, ThemePreference, UIStyle } from '@shared/types'
import { Button } from '../../../components/ui/button'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Switch } from '../../../components/ui/switch'
import { cn } from '../../../lib/utils'
import { useSettings } from '../../../state/settings-store'
import { useUI } from '../../../state/ui-store'
import { openEngineSetup } from '../../home/onboarding-store'
import { ACCENTS } from '../appearance'
import { SettingsRow, SettingsSection } from '../SettingsRow'

export function AppearanceSection() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const ui = settings.ui ?? {}
  const setUi = (patch: Partial<NonNullable<typeof settings.ui>>) =>
    void update((s) => ({ ...s, ui: { ...s.ui, ...patch } }))

  return (
    <>
      <SettingsSection title="Theme" plain>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3">
          {(['dark', 'light', 'system'] as ThemePreference[]).map((t) => (
            <ThemeCard
              key={t}
              theme={t}
              selected={settings.theme === t}
              onSelect={() => void update({ theme: t })}
            />
          ))}
        </div>
      </SettingsSection>

      <SettingsSection title="Interface">
        <SettingsRow
          label="Style"
          description="Linear: calm and precise. Techy: monochrome and mono labels. Balanced: a mix of the two."
        >
          <SegmentedControl<UIStyle>
            aria-label="Style"
            value={ui.style ?? 'classic'}
            onValueChange={(style) => setUi({ style })}
            options={[
              { value: 'classic', label: 'Classic' },
              { value: 'linear', label: 'Linear' },
              { value: 'techy', label: 'Techy' },
              { value: 'balanced', label: 'Balanced' },
            ]}
          />
        </SettingsRow>
        <SettingsRow
          label="Accent colour"
          description="Used for selection, focus rings and primary buttons"
        >
          <div role="radiogroup" aria-label="Accent colour" className="flex items-center gap-2">
            {(Object.keys(ACCENTS) as AccentColor[]).map((a) => {
              const selected = (ui.accent ?? 'blue') === a
              return (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={ACCENTS[a].label}
                  onClick={() => setUi({ accent: a })}
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full ring-offset-2 ring-offset-panel transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-3',
                    selected && 'ring-2 ring-ink',
                  )}
                  style={{ background: ACCENTS[a].dark }}
                >
                  {selected && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                </button>
              )
            })}
          </div>
        </SettingsRow>
        <SettingsRow
          label="UI density"
          description="Compact fits more on screen. Comfortable adds space around rows."
        >
          <SegmentedControl<'compact' | 'comfortable'>
            aria-label="UI density"
            value={ui.density ?? 'compact'}
            onValueChange={(density) => setUi({ density })}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'comfortable', label: 'Comfortable' },
            ]}
          />
        </SettingsRow>
        <SettingsRow
          label="Dock panels to edges"
          description="Attach panels to the window edges instead of floating over the canvas"
        >
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={!!ui.dockPanels}
              onCheckedChange={(dockPanels) => setUi({ dockPanels })}
            />
          )}
        </SettingsRow>
        <SettingsRow
          label="Reduce motion"
          description="Turn off the shimmer and transition animations"
        >
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={!!ui.reduceMotion}
              onCheckedChange={(reduceMotion) => setUi({ reduceMotion })}
            />
          )}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Projects">
        <SettingsRow label="Autosave" description="Save changes a moment after you make them">
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={settings.autosave}
              onCheckedChange={(autosave) => void update({ autosave })}
            />
          )}
        </SettingsRow>
        <SettingsRow label="Welcome tour" description="Show the first-run engine setup again">
          <Button
            size="sm"
            onClick={() => {
              void update({ onboardingCompleted: false })
              useUI.getState().closeSettings()
              useUI.getState().goHome()
              openEngineSetup()
            }}
          >
            Show again
          </Button>
        </SettingsRow>
      </SettingsSection>
    </>
  )
}

/** Mini app preview drawn with fixed spec colours, so each card shows its own theme. */
const PREVIEW = {
  dark: { bg: '#141414', panel: '#1f1f1f', line: '#2c2c2c', text: '#5e5e5e', frame: '#f5f8ff' },
  light: { bg: '#f3f3f3', panel: '#ffffff', line: '#e6e6e6', text: '#d4d4d4', frame: '#ffffff' },
}

function Preview({ mode }: { mode: 'dark' | 'light' }) {
  const c = PREVIEW[mode]
  return (
    <svg viewBox="0 0 160 84" className="h-full w-full" aria-hidden>
      <rect width="160" height="84" fill={c.bg} />
      <rect x="6" y="6" width="34" height="72" rx="3" fill={c.panel} stroke={c.line} />
      <rect x="11" y="13" width="20" height="2.5" rx="1" fill={c.text} />
      <rect x="11" y="20" width="24" height="3" rx="1" fill="var(--color-brand)" />
      <rect x="11" y="27" width="18" height="2.5" rx="1" fill={c.text} />
      <rect x="11" y="33" width="22" height="2.5" rx="1" fill={c.text} />
      <rect x="54" y="18" width="52" height="38" rx="2" fill={c.frame} stroke={c.line} />
      <rect x="60" y="25" width="26" height="3" rx="1" fill="#1a1a1a" />
      <rect x="60" y="31" width="18" height="2" rx="1" fill="#9a9a9a" />
      <rect x="60" y="37" width="12" height="4" rx="1" fill="#0d48ff" />
      <rect x="120" y="6" width="34" height="72" rx="3" fill={c.panel} stroke={c.line} />
      <rect x="125" y="13" width="18" height="5" rx="1.5" fill="#a78bfa" />
      <rect x="125" y="22" width="24" height="2.5" rx="1" fill={c.text} />
      <rect x="125" y="64" width="24" height="8" rx="2" fill={c.line} />
      <rect x="66" y="70" width="28" height="6" rx="3" fill={c.panel} stroke={c.line} />
    </svg>
  )
}

function ThemeCard({
  theme,
  selected,
  onSelect,
}: {
  theme: ThemePreference
  selected: boolean
  onSelect(): void
}) {
  const label = theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'System'
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={onSelect}
      className={cn(
        'overflow-hidden rounded-xl border bg-panel p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand',
        selected ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-line-strong',
      )}
    >
      <div className="relative aspect-[160/84] overflow-hidden rounded-[6px]">
        {theme === 'system' ? (
          <>
            <div className="absolute inset-0">
              <Preview mode="light" />
            </div>
            <div className="absolute inset-0 [clip-path:inset(0_50%_0_0)]">
              <Preview mode="dark" />
            </div>
          </>
        ) : (
          <Preview mode={theme} />
        )}
      </div>
      <div className="mt-2 flex items-center gap-2 px-1 pb-0.5">
        <span
          aria-hidden
          className={cn(
            'flex h-3.5 w-3.5 items-center justify-center rounded-full border',
            selected ? 'border-brand bg-brand' : 'border-line-strong',
          )}
        >
          {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
        </span>
        <span className="text-ui-lg text-ink">{label}</span>
        {theme === 'system' && <span className="text-ui text-ink-3">Follows your computer</span>}
      </div>
    </button>
  )
}
