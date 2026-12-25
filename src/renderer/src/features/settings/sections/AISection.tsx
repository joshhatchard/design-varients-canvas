import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Lock,
  RefreshCw,
  Terminal,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import type { AppSettings, ProviderId, ProviderStatus } from '@shared/types'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { Select } from '../../../components/ui/select'
import { Spinner } from '../../../components/ui/spinner'
import { Stepper } from '../../../components/ui/stepper'
import { Switch } from '../../../components/ui/switch'
import { cn } from '../../../lib/utils'
import { getBridge } from '../../../platform'
import { useSettings } from '../../../state/settings-store'
import { ANTHROPIC_MODELS, CLAUDE_CODE_MODELS, ENGINE_INFO, TIMEOUT_OPTIONS } from '../options'
import { formatDuration, testProvider, type ProviderTestResult } from '../provider-test'
import { SettingsNote, SettingsRow, SettingsSection } from '../SettingsRow'

const ENGINE_ORDER: ProviderId[] = ['claude-code', 'codex', 'anthropic', 'mock']
const ENGINE_ICON: Record<ProviderId, LucideIcon> = {
  'claude-code': Terminal,
  codex: Code2,
  anthropic: KeyRound,
  mock: FlaskConical,
}

type TestState = { running: true } | ({ running: false } & ProviderTestResult)

export function AISection() {
  const settings = useSettings((s) => s.settings)
  const statuses = useSettings((s) => s.providers)
  const detect = useSettings((s) => s.detectProviders)
  const [detecting, setDetecting] = useState(true)
  const [tests, setTests] = useState<Partial<Record<ProviderId, TestState>>>({})

  const redetect = () => {
    setDetecting(true)
    void detect().finally(() => setDetecting(false))
  }
  useEffect(() => {
    // Detect once when the page opens.
    void detect().finally(() => setDetecting(false))
  }, [detect])

  const runTest = async (id: ProviderId) => {
    setTests((t) => ({ ...t, [id]: { running: true } }))
    const result = await testProvider(getBridge(), id, useSettings.getState().settings)
    setTests((t) => ({ ...t, [id]: { running: false, ...result } }))
    // A test is also a fresh detection; keep the badges in sync.
    useSettings.setState((s) => ({
      providers: s.providers.some((p) => p.id === id)
        ? s.providers.map((p) => (p.id === id ? result.status : p))
        : [...s.providers, result.status],
    }))
  }

  return (
    <>
      <SettingsSection
        title="Engine"
        plain
        actions={
          <Button variant="ghost" size="sm" onClick={redetect} disabled={detecting}>
            <RefreshCw className={cn('h-3.5 w-3.5', detecting && 'animate-spin')} />
            Detect again
          </Button>
        }
      >
        <div role="radiogroup" aria-label="Default AI engine" className="space-y-2">
          {ENGINE_ORDER.map((id) => (
            <EngineCard
              key={id}
              id={id}
              settings={settings}
              status={statuses.find((s) => s.id === id)}
              detecting={detecting && statuses.length === 0}
              test={tests[id]}
              onTest={() => void runTest(id)}
            />
          ))}
        </div>
      </SettingsSection>

      <ModelAndLimits settings={settings} />

      <SettingsNote icon={<Lock />}>
        Your designs and prompts go only to the engine you pick.
      </SettingsNote>
    </>
  )
}

function ModelAndLimits({ settings }: { settings: AppSettings }) {
  const update = useSettings((s) => s.update)
  const id = settings.provider
  const parallel = settings.maxConcurrency > 1
  const setModel = (model: string) =>
    void update((s) => {
      if (id === 'anthropic')
        return {
          ...s,
          providers: { ...s.providers, anthropic: { ...s.providers.anthropic, model } },
        }
      if (id === 'claude-code' || id === 'codex')
        return {
          ...s,
          providers: { ...s.providers, [id]: { ...s.providers[id], model: model || undefined } },
        }
      return s
    })

  const modelDescription =
    id === 'claude-code'
      ? 'Claude Code picks the best model for each step'
      : id === 'codex'
        ? 'Leave empty to use the model set in Codex'
        : id === 'anthropic'
          ? 'Opus gives the best designs; Sonnet and Haiku are faster and cheaper'
          : 'The offline demo has no model'

  const timeout = String(settings.generationTimeoutSec ?? 300)
  const main = ENGINE_INFO[settings.provider].name

  return (
    <SettingsSection title="Model & limits">
      <SettingsRow label="Model" description={modelDescription}>
        {id === 'anthropic' ? (
          <Select
            aria-label="Model"
            className="w-56"
            value={settings.providers.anthropic.model}
            onValueChange={setModel}
            options={
              ANTHROPIC_MODELS.some((m) => m.value === settings.providers.anthropic.model)
                ? ANTHROPIC_MODELS
                : [
                    {
                      value: settings.providers.anthropic.model,
                      label: settings.providers.anthropic.model,
                    },
                    ...ANTHROPIC_MODELS,
                  ]
            }
          />
        ) : id === 'claude-code' ? (
          <Select
            aria-label="Model"
            className="w-56"
            value={settings.providers['claude-code'].model ?? ''}
            onValueChange={setModel}
            options={
              CLAUDE_CODE_MODELS.some(
                (m) => m.value === (settings.providers['claude-code'].model ?? ''),
              )
                ? CLAUDE_CODE_MODELS
                : [
                    {
                      value: settings.providers['claude-code'].model!,
                      label: settings.providers['claude-code'].model!,
                    },
                    ...CLAUDE_CODE_MODELS,
                  ]
            }
          />
        ) : id === 'codex' ? (
          <div className="w-56">
            <Input
              aria-label="Model"
              placeholder="Codex default"
              value={settings.providers.codex.model ?? ''}
              onChange={(e) => setModel(e.target.value.trim())}
            />
          </div>
        ) : (
          <span className="text-ui-md text-ink-3">None</span>
        )}
      </SettingsRow>
      <SettingsRow
        label="Run generations in parallel"
        description="Make all variants at once instead of one after another"
      >
        {(labelId) => (
          <Switch
            aria-labelledby={labelId}
            checked={parallel}
            onCheckedChange={(on) =>
              void update({ maxConcurrency: on ? Math.max(3, settings.variantCount) : 1 })
            }
          />
        )}
      </SettingsRow>
      <SettingsRow
        label="Max parallel jobs"
        description="More jobs finish sooner but use up your plan limits faster"
      >
        <Stepper
          aria-label="Max parallel jobs"
          value={settings.maxConcurrency}
          min={1}
          max={8}
          onValueChange={(maxConcurrency) => void update({ maxConcurrency })}
        />
      </SettingsRow>
      <SettingsRow label="Timeout" description="Stop a generation that runs longer than this">
        <Select
          aria-label="Timeout"
          className="w-40"
          value={TIMEOUT_OPTIONS.some((o) => o.value === timeout) ? timeout : '300'}
          onValueChange={(v) => void update({ generationTimeoutSec: Number(v) })}
          options={TIMEOUT_OPTIONS}
        />
      </SettingsRow>
      <SettingsRow
        label="Fallback engine"
        description={`If ${main} hits a usage limit or can't run, Variant tries this one instead`}
      >
        <Select<ProviderId | 'none'>
          aria-label="Fallback engine"
          className="w-52"
          value={settings.fallbackProvider ?? 'none'}
          onValueChange={(v) =>
            void update((s) => ({ ...s, fallbackProvider: v === 'none' ? undefined : v }))
          }
          options={[
            { value: 'none', label: 'None' },
            ...ENGINE_ORDER.filter((e) => e !== settings.provider).map((e) => ({
              value: e,
              label: ENGINE_INFO[e].name,
            })),
          ]}
        />
      </SettingsRow>
    </SettingsSection>
  )
}

function EngineCard({
  id,
  settings,
  status,
  detecting,
  test,
  onTest,
}: {
  id: ProviderId
  settings: AppSettings
  status?: ProviderStatus
  detecting: boolean
  test?: TestState
  onTest(): void
}) {
  const update = useSettings((s) => s.update)
  const info = ENGINE_INFO[id]
  const Icon = ENGINE_ICON[id]
  const selected = settings.provider === id
  const isWeb = getBridge().platform === 'web'
  const isCli = id === 'claude-code' || id === 'codex'
  const showInstall = !!info.helpUrl && status && !status.available && id !== 'anthropic'
  const choose = () =>
    void update((s) => ({
      ...s,
      provider: id,
      fallbackProvider: s.fallbackProvider === id ? undefined : s.fallbackProvider,
    }))

  const testButton = (
    <Button
      size="sm"
      variant="outline"
      onClick={onTest}
      disabled={test?.running}
      aria-label={`Test ${info.name}`}
    >
      {test?.running && <Spinner className="h-3.5 w-3.5" label="Testing" />}
      Test
    </Button>
  )

  return (
    <div
      className={cn(
        'rounded-xl border transition-colors',
        selected ? 'border-brand bg-brand/10' : 'border-line bg-panel hover:border-line-strong',
      )}
    >
      <div className="flex items-start gap-3 p-3.5">
        <input
          type="radio"
          name="ai-engine"
          aria-label={info.name}
          checked={selected}
          onChange={choose}
          className="mt-2.5 h-3.5 w-3.5 accent-[var(--color-brand)]"
        />
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-panel-2 text-ink-2">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={choose} className="text-ui-lg font-medium text-ink">
              {info.name}
            </button>
            <StatusBadge id={id} status={status} detecting={detecting} settings={settings} />
            {settings.fallbackProvider === id && <Badge>Fallback</Badge>}
          </div>
          <p className="mt-0.5 text-ui-md text-ink-2">{info.blurb}</p>
          {status && !status.available && status.detail && (
            <p className="mt-0.5 text-ui-md text-ink-3">{status.detail}</p>
          )}

          {isCli && selected && !isWeb && <CliPath id={id} settings={settings} test={testButton} />}
          {id === 'anthropic' && <ApiKey settings={settings} />}
          <TestLine test={test} />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {showInstall && (
            <Button
              variant="link"
              size="sm"
              onClick={() => void getBridge().shell.openExternal(info.helpUrl!)}
            >
              {info.helpLabel} <ExternalLink className="h-3 w-3" />
            </Button>
          )}
          {!(isCli && selected && !isWeb) && !showInstall && testButton}
        </div>
      </div>
    </div>
  )
}

function StatusBadge({
  id,
  status,
  detecting,
  settings,
}: {
  id: ProviderId
  status?: ProviderStatus
  detecting: boolean
  settings: AppSettings
}) {
  if (!status) return detecting ? <Badge>Checking…</Badge> : null
  if (id === 'anthropic' && !settings.providers.anthropic.apiKey) return <Badge>No key yet</Badge>
  if (status.available)
    return (
      <>
        <Badge className="bg-ok text-white">
          <CheckCircle2 /> {id === 'mock' ? 'Ready' : 'Connected'}
        </Badge>
        {status.version && <span className="text-ui text-ink-3">{status.version}</span>}
      </>
    )
  return <Badge>{id === 'claude-code' || id === 'codex' ? 'Not installed' : 'Not set up'}</Badge>
}

function TestLine({ test }: { test?: TestState }) {
  if (!test) return null
  if (test.running)
    return (
      <p role="status" className="mt-2 text-ui-md text-ink-2">
        Sending a tiny test prompt…
      </p>
    )
  return (
    <p
      role="status"
      className={cn(
        'mt-2 flex items-start gap-1.5 text-ui-md',
        test.ok ? 'text-ok' : 'text-danger',
      )}
    >
      {test.ok ? (
        <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" />
      ) : (
        <XCircle className="mt-px h-3.5 w-3.5 shrink-0" />
      )}
      <span>
        {test.ok
          ? `Test passed · replied in ${formatDuration(test.ms)}: “${test.reply}”`
          : `Test failed: ${test.error}`}
      </span>
    </p>
  )
}

function CliPath({
  id,
  settings,
  test,
}: {
  id: 'claude-code' | 'codex'
  settings: AppSettings
  test: React.ReactNode
}) {
  const update = useSettings((s) => s.update)
  const cfg = settings.providers[id]
  return (
    <div className="mt-2.5 flex items-center gap-2">
      <Input
        aria-label={`${ENGINE_INFO[id].name} command path`}
        className="font-mono"
        leading={<Terminal />}
        value={cfg.binaryPath ?? ''}
        placeholder={`Find "${id === 'codex' ? 'codex' : 'claude'}" on PATH`}
        onChange={(e) =>
          void update((s) => ({
            ...s,
            providers: {
              ...s.providers,
              [id]: { ...s.providers[id], binaryPath: e.target.value || undefined },
            },
          }))
        }
      />
      {test}
    </div>
  )
}

function ApiKey({ settings }: { settings: AppSettings }) {
  const update = useSettings((s) => s.update)
  const [reveal, setReveal] = useState(false)
  return (
    <div className="mt-2.5 space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="flex h-8 shrink-0 items-center rounded-[6px] border border-line-strong px-3 text-ui-md text-ink">
          Anthropic
        </span>
        <div className="relative w-full">
          <Input
            aria-label="Anthropic API key"
            type={reveal ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            leading={<KeyRound />}
            className="pr-8 font-mono"
            value={settings.providers.anthropic.apiKey ?? ''}
            placeholder="sk-ant-…  paste your key"
            onChange={(e) =>
              void update((s) => ({
                ...s,
                providers: {
                  ...s.providers,
                  anthropic: {
                    ...s.providers.anthropic,
                    apiKey: e.target.value.trim() || undefined,
                  },
                },
              }))
            }
          />
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            aria-label={reveal ? 'Hide key' : 'Show key'}
            className="absolute top-1/2 right-2 -translate-y-1/2 text-ink-3 hover:text-ink"
          >
            {reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-ui text-ink-3">
        <Lock className="h-3 w-3" /> Stored on this device only
      </p>
    </div>
  )
}
