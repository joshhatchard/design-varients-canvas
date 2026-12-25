import { useState } from 'react'
import { Download, HardDrive, KeyRound, ShieldCheck } from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { ConfirmDialog } from '../../../components/ui/dialog'
import { emit } from '../../../lib/event-bus'
import { getBridge } from '../../../platform'
import { useSettings } from '../../../state/settings-store'
import { useUI } from '../../../state/ui-store'
import { ENGINE_INFO } from '../options'
import { settingsForExport } from '../settings-file'
import { SettingsRow, SettingsSection } from '../SettingsRow'

export function PrivacySection() {
  const settings = useSettings((s) => s.settings)
  const reset = useSettings((s) => s.reset)
  const [confirm, setConfirm] = useState<null | 'settings' | 'everything'>(null)
  const bridge = getBridge()
  const where = bridge.platform === 'web' ? 'this browser' : 'this computer'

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
        <SettingsRow
          label="No Variant account needed"
          description={`You sign in to your AI engine, not to Variant. Right now that's ${ENGINE_INFO[settings.provider].name}.`}
        >
          <Button size="sm" onClick={() => useUI.getState().openSettings('ai')}>
            Change engine
          </Button>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="What leaves this computer">
        <ul className="divide-y divide-line">
          <Fact icon={<ShieldCheck />}>
            No telemetry or analytics. Nothing about you or your designs is sent to us.
          </Fact>
          <Fact icon={<ShieldCheck />}>
            Prompts and screens go only to the AI engine you pick. Claude Code and Codex run with
            their own logins; Variant never reads those credentials.
          </Fact>
          <Fact icon={<KeyRound />}>An API key, if you add one, is stored on {where} only.</Fact>
          <Fact icon={<HardDrive />}>Projects are saved on {where}.</Fact>
        </ul>
      </SettingsSection>

      <SettingsSection title="Your data">
        <SettingsRow
          label="Export settings"
          description="Save your settings as a JSON file. Your API key is left out."
        >
          <Button size="sm" onClick={() => void exportSettings()}>
            <Download className="h-3.5 w-3.5" /> Export
          </Button>
        </SettingsRow>
        <SettingsRow
          label="Reset settings"
          description="Back to the defaults. Keeps your AI engine and API key."
        >
          <Button size="sm" onClick={() => setConfirm('settings')}>
            Reset
          </Button>
        </SettingsRow>
        <SettingsRow
          label="Reset everything"
          description="Every setting back to its default, and the saved API key removed. Projects stay."
        >
          <Button size="sm" variant="danger" onClick={() => setConfirm('everything')}>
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

function Fact({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 px-4 py-3 text-ui-md text-ink-2 [&_svg]:mt-px [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:text-ok">
      {icon}
      <span>{children}</span>
    </li>
  )
}
