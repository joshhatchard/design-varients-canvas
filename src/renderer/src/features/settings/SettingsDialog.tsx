import { useEffect } from 'react'
import type { ProviderId, SettingsTab } from '@shared/types'
import { Dialog } from '../../components/ui/dialog'
import { Input, Label } from '../../components/ui/input'
import { cn } from '../../lib/utils'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'ai', label: 'AI engine' },
  { id: 'generation', label: 'Generation' },
  { id: 'canvas', label: 'Canvas' },
  { id: 'export', label: 'Export' },
  { id: 'about', label: 'About' },
]

/**
 * Settings. The basics are wired (provider, variant count, theme, interview depth).
 * TODO(settings workstream): every AppSettings field, provider test run,
 * per-task models, keyboard shortcuts list, reset to defaults, About.
 */
export function SettingsDialog() {
  const { open, tab } = useUI((s) => s.settings)
  const openSettings = useUI((s) => s.openSettings)
  const close = useUI((s) => s.closeSettings)
  const { settings, update, providers, detectProviders } = useSettings()

  useEffect(() => {
    if (open && tab === 'ai') void detectProviders()
  }, [open, tab, detectProviders])

  return (
    <Dialog open={open} onClose={close} title="Settings" className="h-[560px]">
      <div className="flex h-full">
        <nav className="w-44 border-r border-line p-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => openSettings(t.id)}
              className={cn(
                'block w-full rounded px-2 py-1.5 text-left text-ui-md',
                tab === t.id ? 'bg-panel-2 text-ink' : 'text-ink-2 hover:text-ink',
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="flex-1 space-y-5 p-5">
          {tab === 'general' && (
            <Row label="Theme">
              <select
                className="h-7 rounded bg-panel-2 px-2"
                value={settings.theme}
                onChange={(e) => void update({ theme: e.target.value as typeof settings.theme })}
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
                <option value="system">System</option>
              </select>
            </Row>
          )}
          {tab === 'ai' && (
            <>
              {providers.map((p) => (
                <label
                  key={p.id}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 hover:border-line-strong"
                >
                  <input
                    type="radio"
                    name="provider"
                    checked={settings.provider === p.id}
                    onChange={() => void update({ provider: p.id as ProviderId })}
                    className="mt-0.5"
                  />
                  <div className="flex-1">
                    <div className="text-ui-lg">{p.label}</div>
                    <div className={cn('text-ui', p.available ? 'text-ok' : 'text-ink-3')}>
                      {p.available ? `Ready ${p.version ?? ''}` : p.detail}
                    </div>
                  </div>
                </label>
              ))}
              <Row label="Anthropic API key">
                <Input
                  type="password"
                  value={settings.providers.anthropic.apiKey ?? ''}
                  placeholder="sk-ant-…"
                  onChange={(e) =>
                    void update((s) => ({
                      ...s,
                      providers: {
                        ...s.providers,
                        anthropic: { ...s.providers.anthropic, apiKey: e.target.value },
                      },
                    }))
                  }
                />
              </Row>
            </>
          )}
          {tab === 'generation' && (
            <>
              <Row label={`Variants per generation: ${settings.variantCount}`}>
                <input
                  type="range"
                  min={1}
                  max={8}
                  value={settings.variantCount}
                  onChange={(e) => void update({ variantCount: Number(e.target.value) })}
                />
              </Row>
              <Row label="Interview depth">
                <select
                  className="h-7 rounded bg-panel-2 px-2"
                  value={settings.interviewDepth}
                  onChange={(e) =>
                    void update({
                      interviewDepth: e.target.value as typeof settings.interviewDepth,
                    })
                  }
                >
                  <option value="off">Off</option>
                  <option value="quick">Quick</option>
                  <option value="standard">Standard</option>
                  <option value="deep">Deep</option>
                </select>
              </Row>
            </>
          )}
          {tab !== 'general' && tab !== 'ai' && tab !== 'generation' && (
            <div className="text-ink-3">Coming soon.</div>
          )}
        </div>
      </div>
    </Dialog>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
}
