import { useEffect, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  ExternalLink,
  FlaskConical,
  KeyRound,
  Lock,
  RefreshCw,
  Terminal,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import type { ProviderId, ProviderStatus } from '@shared/types'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Spinner } from '../../components/ui/spinner'
import { cn } from '../../lib/utils'
import { getBridge } from '../../platform'
import { useSettings } from '../../state/settings-store'
import { ENGINE_INFO } from '../settings/options'
import { formatDuration, testProvider, type ProviderTestResult } from '../settings/provider-test'
import { useOnboarding } from './onboarding-store'

const STEPS = ['Engine', 'Design system', 'First page'] as const
const ENGINES: ProviderId[] = ['claude-code', 'codex', 'anthropic', 'mock']
const ICONS: Record<ProviderId, LucideIcon> = {
  'claude-code': Terminal,
  codex: Code2,
  anthropic: KeyRound,
  mock: FlaskConical,
}

type TestState = { running: true } | ({ running: false } & ProviderTestResult)

/**
 * First-run engine setup (Figma 1.3 "Connect an AI engine"): a full-window
 * step that opens only when asked (from the first-launch page or the engine
 * card), so a fresh install can still go straight to New project.
 * Continue starts a project, whose interview is the "Design system" step.
 */
export function ConnectEngine({ onContinue }: { onContinue(): void }) {
  const open = useOnboarding((s) => s.open)
  const setOpen = useOnboarding((s) => s.setOpen)
  const settings = useSettings((s) => s.settings)
  const statuses = useSettings((s) => s.providers)
  const update = useSettings((s) => s.update)
  const detect = useSettings((s) => s.detectProviders)
  const [test, setTest] = useState<TestState | null>(null)

  useEffect(() => {
    if (open) void detect()
  }, [open, detect])

  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setOpen(false)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, setOpen])

  if (!open) return null

  const finish = (next: 'skip' | 'continue') => {
    void update({ onboardingCompleted: true })
    setOpen(false)
    if (next === 'continue') onContinue()
  }
  const choose = (id: ProviderId) => {
    setTest(null)
    void update((s) => ({
      ...s,
      provider: id,
      fallbackProvider: s.fallbackProvider === id ? undefined : s.fallbackProvider,
    }))
  }
  const runTest = async () => {
    setTest({ running: true })
    const r = await testProvider(getBridge(), settings.provider, useSettings.getState().settings)
    setTest({ running: false, ...r })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-engine-title"
      data-testid="connect-engine"
      className="fixed inset-0 z-40 flex flex-col overflow-auto bg-app text-ink"
    >
      <header className="drag-region flex h-10 shrink-0 items-center justify-center border-b border-line">
        <span className="text-ui-lg font-medium">Welcome to Variant</span>
      </header>
      <div className="flex flex-1 flex-col items-center px-6 py-10">
        <ol aria-label="Setup steps" className="mb-6 flex items-center gap-3">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span
                aria-current={i === 0 ? 'step' : undefined}
                className={cn(
                  'flex h-[18px] w-[18px] items-center justify-center rounded-full text-ui font-semibold',
                  i === 0 ? 'bg-brand text-brand-ink' : 'bg-panel-2 text-ink-3',
                )}
              >
                {i + 1}
              </span>
              <span className={cn('text-ui-md', i === 0 ? 'text-ink' : 'text-ink-3')}>{s}</span>
              {i < STEPS.length - 1 && <span className="ml-1 h-px w-8 bg-line-strong" />}
            </li>
          ))}
        </ol>

        <div className="w-full max-w-[560px] rounded-2xl border border-line bg-panel p-6 shadow-2xl">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-300">
            <Cpu className="h-5 w-5" />
          </span>
          <h1
            id="connect-engine-title"
            className="mt-4 text-[20px] leading-7 font-semibold tracking-[-0.01em]"
          >
            Connect an AI engine
          </h1>
          <p className="mt-1 text-ui-lg text-ink-2">
            Variant runs on your computer and uses your own subscription. Your prompts go straight
            from here to the engine you pick.
          </p>

          <div role="radiogroup" aria-label="AI engine" className="mt-5 space-y-2">
            {ENGINES.map((id) => (
              <EngineOption
                key={id}
                id={id}
                status={statuses.find((s) => s.id === id)}
                selected={settings.provider === id}
                onSelect={() => choose(id)}
                apiKey={settings.providers.anthropic.apiKey}
                onApiKey={(apiKey) =>
                  void update((s) => ({
                    ...s,
                    providers: { ...s.providers, anthropic: { ...s.providers.anthropic, apiKey } },
                  }))
                }
              />
            ))}
          </div>

          {test && (
            <div
              role="status"
              className={cn(
                'mt-4 flex items-center gap-2 rounded-lg bg-panel-2 px-3 py-2.5 text-ui-md',
                test.running ? 'text-ink-2' : test.ok ? 'text-ok' : 'text-danger',
              )}
            >
              {test.running ? (
                <>
                  <Spinner className="h-3.5 w-3.5" label="Testing" /> Sending a tiny test prompt…
                </>
              ) : test.ok ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Connection works.{' '}
                  {ENGINE_INFO[settings.provider].name} replied in {formatDuration(test.ms)}.
                </>
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5 shrink-0" /> {test.error}
                </>
              )}
            </div>
          )}

          <div className="mt-6 flex items-center gap-2">
            <Button variant="outline" onClick={() => void runTest()} disabled={test?.running}>
              <RefreshCw className="h-3.5 w-3.5" /> Test connection
            </Button>
            <span className="flex-1" />
            <Button variant="ghost" onClick={() => finish('skip')}>
              Skip for now
            </Button>
            <Button variant="primary" onClick={() => finish('continue')}>
              <ArrowRight className="h-3.5 w-3.5" /> Continue
            </Button>
          </div>
        </div>
        <p className="mt-4 text-ui-md text-ink-3">
          You can switch engines any time in Settings › AI engine.
        </p>
      </div>
    </div>
  )
}

function EngineOption({
  id,
  status,
  selected,
  onSelect,
  apiKey,
  onApiKey,
}: {
  id: ProviderId
  status?: ProviderStatus
  selected: boolean
  onSelect(): void
  apiKey?: string
  onApiKey(key: string | undefined): void
}) {
  const info = ENGINE_INFO[id]
  const Icon = ICONS[id]
  const isCli = id === 'claude-code' || id === 'codex'
  const ready = status?.available && (id !== 'anthropic' || !!apiKey)
  return (
    <div
      className={cn(
        'rounded-xl border p-3 transition-colors',
        selected ? 'border-brand bg-brand/10' : 'border-line hover:border-line-strong',
      )}
    >
      <div className="flex items-center gap-3">
        <input
          type="radio"
          name="onboarding-engine"
          aria-label={info.name}
          checked={selected}
          onChange={onSelect}
          className="h-3.5 w-3.5 accent-[var(--color-brand)]"
        />
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-panel-2 text-ink-2">
          <Icon className="h-4 w-4" />
        </span>
        <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-2">
            <span className="text-ui-lg font-medium text-ink">{info.name}</span>
            {status &&
              (ready ? (
                <Badge className="bg-ok text-white">{isCli ? 'Detected' : 'Ready'}</Badge>
              ) : (
                <Badge>
                  {isCli ? 'Not found' : id === 'anthropic' ? 'Needs a key' : 'Not set up'}
                </Badge>
              ))}
          </span>
          <span className="mt-0.5 block text-ui-md text-ink-2">
            {isCli && status && !status.available ? (status.detail ?? info.blurb) : info.blurb}
          </span>
        </button>
        {isCli && status && !status.available && info.helpUrl && (
          <Button
            variant="link"
            size="sm"
            onClick={() => void getBridge().shell.openExternal(info.helpUrl!)}
          >
            Install guide <ExternalLink className="h-3 w-3" />
          </Button>
        )}
        {ready && selected && <CheckCircle2 className="h-4 w-4 text-ok" aria-label="Ready" />}
      </div>
      {id === 'anthropic' && selected && (
        <div className="mt-3 space-y-1 pl-[60px]">
          <Input
            aria-label="API key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            leading={<Lock />}
            className="font-mono"
            placeholder="sk-ant-…  paste your key"
            value={apiKey ?? ''}
            onChange={(e) => onApiKey(e.target.value.trim() || undefined)}
          />
          <p className="text-ui text-ink-3">Stored on this device only. Never sent to Variant.</p>
        </div>
      )}
    </div>
  )
}
