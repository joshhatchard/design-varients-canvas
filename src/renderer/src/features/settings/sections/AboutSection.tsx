import { ExternalLink, Keyboard, Laptop, Layers3 } from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { getBridge } from '../../../platform'
import { APP_NAME, APP_VERSION, REPO_URL } from '../app-info'
import { CHANGELOG } from '../changelog'
import { openShortcutCheatSheet } from '../cheat-sheet-store'
import { SettingsRow, SettingsSection } from '../SettingsRow'

const OS_LABEL = { mac: 'macOS', windows: 'Windows', linux: 'Linux', web: 'Web browser' } as const

export function AboutSection() {
  const bridge = getBridge()
  return (
    <>
      <div className="mb-7 flex items-center gap-4 rounded-xl border border-line bg-panel p-4">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-brand-ink">
          <Layers3 className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] leading-6 font-semibold">{APP_NAME}</div>
          <div className="text-ui-md text-ink-2">
            Version {APP_VERSION} · {OS_LABEL[bridge.os]} ·{' '}
            {bridge.platform === 'desktop' ? 'Desktop app' : 'Web build'}
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={() => void bridge.shell.openExternal(REPO_URL)}>
          Source <ExternalLink className="h-3 w-3" />
        </Button>
      </div>

      <SettingsSection title="Help">
        <SettingsRow
          label="Keyboard shortcuts"
          description="Every shortcut on one page. Press ? any time."
        >
          <Button size="sm" onClick={openShortcutCheatSheet}>
            <Keyboard className="h-3.5 w-3.5" /> Show
          </Button>
        </SettingsRow>
        <SettingsRow
          label="Report a problem"
          description="Open an issue with what happened and your version."
        >
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void bridge.shell.openExternal(`${REPO_URL}/issues/new`)}
          >
            Open issues <ExternalLink className="h-3 w-3" />
          </Button>
        </SettingsRow>
        <SettingsRow label="Running on">
          <span className="flex items-center gap-1.5 text-ui-md text-ink-2">
            <Laptop className="h-3.5 w-3.5" />
            {OS_LABEL[bridge.os]}
          </span>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="What's new">
        {CHANGELOG.map((entry) => (
          <div key={entry.version} className="border-b border-line px-4 py-3 last:border-b-0">
            <div className="flex items-baseline gap-2">
              <span className="text-ui-lg font-medium text-ink">Version {entry.version}</span>
              <span className="text-ui text-ink-3">
                {new Date(`${entry.date}T00:00:00`).toLocaleDateString(undefined, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-ui-md text-ink-2 marker:text-ink-3">
              {entry.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </SettingsSection>
    </>
  )
}
