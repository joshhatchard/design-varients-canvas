import { useState } from 'react'
import { Download, ExternalLink, KeyRound, Laptop, ShieldCheck } from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { ConfirmDialog } from '../../../components/ui/dialog'
import { emit } from '../../../lib/event-bus'
import { getBridge } from '../../../platform'
import { useSettings } from '../../../state/settings-store'
import { useUI } from '../../../state/ui-store'
import { APP_NAME, APP_VERSION, REPO_URL } from '../app-info'
import { ENGINE_INFO } from '../options'
import { settingsForExport } from '../settings-file'
import { SettingsRow, SettingsSection } from '../SettingsRow'

const OS_LABEL = { mac: 'macOS', windows: 'Windows', linux: 'Linux', web: 'Web browser' } as const

export function AboutSection() {
  const settings = useSettings((s) => s.settings)
  const reset = useSettings((s) => s.reset)
  const [confirm, setConfirm] = useState<null | 'settings' | 'everything'>(null)
  const bridge = getBridge()
  const engine = ENGINE_INFO[settings.provider]

  const exportSettings = async () => {
    const json = JSON.stringify(settingsForExport(settings), null, 2)
    const saved = await bridge.files.saveAs(
      'variant-settings.json',
      new TextEncoder().encode(json),
      'application/json',
    )
    if (saved) emit({ type: 'toast', level: 'success', message: 'Settings exported.' })
  }

  return (
    <>
      <SettingsSection title="Account">
        <div className="mt-3 flex items-start gap-3 rounded-xl border border-line bg-panel p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-panel-2 text-ink-2">
            <KeyRound className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-ui-lg font-medium">No Variant account needed</div>
            <p className="mt-0.5 text-ui-md text-ink-2">
              You sign in to your AI engine, not to Variant. Right now that's{' '}
              <span className="text-ink">{engine.name}</span>. Projects are saved on this{' '}
              {bridge.platform === 'web' ? 'browser' : 'computer'}.
            </p>
          </div>
          <Button size="sm" onClick={() => useUI.getState().openSettings('ai')}>
            Change engine
          </Button>
        </div>
        <ul className="mt-3 space-y-2 text-ui-md text-ink-2">
          <li className="flex gap-2">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-ok" />
            No telemetry or analytics. Nothing about you or your designs is sent to us.
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-ok" />
            Claude Code and Codex run with their own logins. Variant never reads those credentials.
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-ok" />
            An API key, if you add one, stays in this app's local storage.
          </li>
        </ul>
      </SettingsSection>

      <SettingsSection title="About">
        <SettingsRow label={APP_NAME} description="AI screen design on an infinite canvas.">
          <span className="font-mono text-ui-md text-ink-2">v{APP_VERSION}</span>
        </SettingsRow>
        <SettingsRow label="Running on">
          <span className="flex items-center gap-1.5 text-ui-md text-ink-2">
            <Laptop className="h-3.5 w-3.5" />
            {OS_LABEL[bridge.os]} · {bridge.platform === 'desktop' ? 'Desktop app' : 'Web build'}
          </span>
        </SettingsRow>
        <SettingsRow label="Source code">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void bridge.shell.openExternal(REPO_URL)}
          >
            GitHub <ExternalLink className="h-3 w-3" />
          </Button>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Data">
        <SettingsRow
          label="Export settings"
          description="Save your settings as a JSON file. Your API key is left out."
        >
          <Button onClick={() => void exportSettings()}>
            <Download className="h-3.5 w-3.5" /> Export
          </Button>
        </SettingsRow>
        <SettingsRow
          label="Reset settings"
          description="Back to the defaults. Keeps your AI engine and API key."
        >
          <Button onClick={() => setConfirm('settings')}>Reset</Button>
        </SettingsRow>
        <SettingsRow
          label="Reset everything"
          description="Defaults for every setting, and removes the saved API key. Projects are not touched."
        >
          <Button variant="danger" onClick={() => setConfirm('everything')}>
            Reset everything
          </Button>
        </SettingsRow>
      </SettingsSection>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'everything' ? 'Reset everything?' : 'Reset settings?'}
        description={
          confirm === 'everything'
            ? 'Every setting goes back to its default and the saved API key is removed. Your projects stay.'
            : 'Every setting goes back to its default. Your AI engine, API key and projects stay.'
        }
        confirmLabel="Reset"
        danger={confirm === 'everything'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          void reset({ everything: confirm === 'everything' })
          setConfirm(null)
          emit({ type: 'toast', level: 'success', message: 'Settings reset.' })
        }}
      />
    </>
  )
}
