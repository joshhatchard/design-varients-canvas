import { useEffect } from 'react'
import { Cpu, Settings } from 'lucide-react'
import { Kbd } from '../../components/ui/kbd'
import { cn } from '../../lib/utils'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { ENGINE_INFO } from '../settings/options'
import { openEngineSetup } from './onboarding-store'
import { PlanUsage } from './PlanUsage'

/** Bottom of the home sidebar (Figma 1.1 / 1.2): which engine is linked, and Settings. */
export function EngineStatusCard() {
  const provider = useSettings((s) => s.settings.provider)
  const apiKey = useSettings((s) => s.settings.providers.anthropic.apiKey)
  const status = useSettings((s) => s.providers.find((p) => p.id === s.settings.provider))
  const detect = useSettings((s) => s.detectProviders)
  useEffect(() => {
    void detect()
  }, [detect])

  const linked = !!status?.available && (provider !== 'anthropic' || !!apiKey)
  const name = ENGINE_INFO[provider].name

  return (
    <div data-testid="engine-status" className="rounded-xl border border-line bg-panel-2/60 p-3">
      <div className="text-ui text-ink-3">Engine</div>
      <div className="mt-1.5 flex items-center gap-2 text-ui-md text-ink">
        <span
          aria-hidden
          className={cn(
            'h-2 w-2 shrink-0 rounded-full',
            status ? (linked ? 'bg-ok' : 'bg-amber-400') : 'bg-line-strong',
          )}
        />
        <span className="truncate">
          {!status
            ? 'Checking…'
            : linked
              ? `${name} connected${status.version ? ` · ${status.version}` : ''}`
              : 'No AI engine linked yet'}
        </span>
      </div>
      {linked && (provider === 'claude-code' || provider === 'codex') && (
        <PlanUsage provider={provider} />
      )}
      {status && !linked && (
        <p className="mt-1.5 text-ui text-ink-2">
          Link Claude Code, Codex or an API key to start designing.
        </p>
      )}
      <div className="mt-2.5 border-t border-line pt-2">
        {status && !linked ? (
          <button
            type="button"
            onClick={openEngineSetup}
            className="flex h-7 w-full items-center gap-2 rounded-[6px] px-1 text-left text-ui-md font-medium text-brand hover:bg-panel-hover"
          >
            <Cpu className="h-3.5 w-3.5" /> Link an engine
          </button>
        ) : (
          <button
            type="button"
            onClick={() => useUI.getState().openSettings()}
            className="flex h-7 w-full items-center gap-2 rounded-[6px] px-1 text-left text-ui-md text-ink-2 hover:bg-panel-hover hover:text-ink"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="flex-1">Settings</span>
            <Kbd binding="mod+," />
          </button>
        )}
      </div>
    </div>
  )
}
