import { useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, Eye, EyeOff, RefreshCw, XCircle, Zap } from 'lucide-react'
import type { AppSettings, ProviderId, ProviderStatus } from '@shared/types'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Input, Label } from '../../../components/ui/input'
import { Select } from '../../../components/ui/select'
import { Spinner } from '../../../components/ui/spinner'
import { cn } from '../../../lib/utils'
import { getBridge } from '../../../platform'
import { useSettings } from '../../../state/settings-store'
import { ANTHROPIC_MODELS, ENGINE_INFO } from '../options'
import { formatDuration, testProvider, type ProviderTestResult } from '../provider-test'
import { SettingsRow, SettingsSection } from '../SettingsRow'

const ENGINE_ORDER: ProviderId[] = ['claude-code', 'codex', 'anthropic', 'mock']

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
    <SettingsSection
      title="AI engine"
      description="Pick which AI designs your screens. Variant uses your own tools and logins and never sees your credentials."
      actions={
        <Button variant="ghost" size="sm" onClick={redetect} disabled={detecting}>
          <RefreshCw className={cn('h-3.5 w-3.5', detecting && 'animate-spin')} />
          Check again
        </Button>
      }
    >
      <div role="radiogroup" aria-label="Default AI engine" className="mt-3 space-y-2">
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
      <FallbackRow settings={settings} />
    </SettingsSection>
  )
}

function FallbackRow({ settings }: { settings: AppSettings }) {
  const update = useSettings((s) => s.update)
  const main = ENGINE_INFO[settings.provider].name
  return (
    <SettingsRow
      className="mt-4"
      label="Fallback engine"
      description={`If ${main} hits a usage limit or can't run, Variant tries this one instead.`}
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
          ...ENGINE_ORDER.filter((id) => id !== settings.provider).map((id) => ({
            value: id,
            label: ENGINE_INFO[id].name,
          })),
        ]}
      />
    </SettingsRow>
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
  const selected = settings.provider === id
  const isWeb = getBridge().platform === 'web'
  const choose = () =>
    void update((s) => ({
      ...s,
      provider: id,
      fallbackProvider: s.fallbackProvider === id ? undefined : s.fallbackProvider,
    }))

  return (
    <div
      className={cn(
        'rounded-xl border bg-panel transition-colors',
        selected ? 'border-brand' : 'border-line hover:border-line-strong',
      )}
    >
      <div className="flex items-start gap-3 p-3.5">
        <input
          type="radio"
          name="ai-engine"
          aria-label={info.name}
          checked={selected}
          onChange={choose}
          className="mt-1 h-3.5 w-3.5 accent-[var(--color-brand)]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={choose} className="text-ui-lg font-medium text-ink">
              {info.name}
            </button>
            <StatusBadge status={status} detecting={detecting} />
            {selected && <Badge tone="accent">Default</Badge>}
            {settings.fallbackProvider === id && <Badge>Fallback</Badge>}
          </div>
          <p className="mt-0.5 text-ui-md text-ink-2">{info.blurb}</p>
          {status && !status.available && status.detail && (
            <p className="mt-1 text-ui-md text-ink-3">{status.detail}</p>
          )}
          <TestLine test={test} />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {info.helpUrl && status && !status.available && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void getBridge().shell.openExternal(info.helpUrl!)}
            >
              {info.helpLabel} <ExternalLink className="h-3 w-3" />
            </Button>
          )}
          <Button
            size="sm"
            onClick={onTest}
            disabled={test?.running}
            aria-label={`Test ${info.name}`}
          >
            {test?.running ? (
              <Spinner className="h-3.5 w-3.5" label="Testing" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            Test
          </Button>
        </div>
      </div>
      {(id === 'claude-code' || id === 'codex') && !isWeb && (
        <CliOptions id={id} settings={settings} />
      )}
      {id === 'anthropic' && <AnthropicOptions settings={settings} />}
    </div>
  )
}

function StatusBadge({ status, detecting }: { status?: ProviderStatus; detecting: boolean }) {
  if (!status) return detecting ? <Badge>Checking…</Badge> : null
  if (status.available)
    return (
      <Badge tone="success">
        <CheckCircle2 /> Ready{status.version ? ` · ${status.version}` : ''}
      </Badge>
    )
  return <Badge tone="neutral">Not set up</Badge>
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
          ? `Working. Answered in ${formatDuration(test.ms)}: “${test.reply}”`
          : `Test failed: ${test.error}`}
      </span>
    </p>
  )
}

function CliOptions({ id, settings }: { id: 'claude-code' | 'codex'; settings: AppSettings }) {
  const update = useSettings((s) => s.update)
  const cfg = settings.providers[id]
  const set = (patch: Partial<typeof cfg>) =>
    void update((s) => ({
      ...s,
      providers: { ...s.providers, [id]: { ...s.providers[id], ...patch } },
    }))
  return (
    <div className="grid grid-cols-2 gap-3 border-t border-line px-3.5 py-3 pl-10">
      <div className="space-y-1">
        <Label htmlFor={`${id}-model`}>Model</Label>
        <Input
          id={`${id}-model`}
          value={cfg.model ?? ''}
          placeholder="CLI default"
          onChange={(e) => set({ model: e.target.value || undefined })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-path`}>Command path</Label>
        <Input
          id={`${id}-path`}
          className="font-mono"
          value={cfg.binaryPath ?? ''}
          placeholder={`Find "${id === 'codex' ? 'codex' : 'claude'}" on PATH`}
          onChange={(e) => set({ binaryPath: e.target.value || undefined })}
        />
      </div>
    </div>
  )
}

function AnthropicOptions({ settings }: { settings: AppSettings }) {
  const update = useSettings((s) => s.update)
  const [reveal, setReveal] = useState(false)
  const cfg = settings.providers.anthropic
  const set = (patch: Partial<typeof cfg>) =>
    void update((s) => ({
      ...s,
      providers: { ...s.providers, anthropic: { ...s.providers.anthropic, ...patch } },
    }))
  const models = ANTHROPIC_MODELS.some((m) => m.value === cfg.model)
    ? ANTHROPIC_MODELS
    : [{ value: cfg.model, label: cfg.model }, ...ANTHROPIC_MODELS]
  return (
    <div className="grid grid-cols-[1fr_200px] gap-3 border-t border-line px-3.5 py-3 pl-10">
      <div className="space-y-1">
        <Label htmlFor="anthropic-key">API key</Label>
        <div className="relative">
          <Input
            id="anthropic-key"
            type={reveal ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            className="pr-8 font-mono"
            value={cfg.apiKey ?? ''}
            placeholder="sk-ant-…"
            onChange={(e) => set({ apiKey: e.target.value.trim() || undefined })}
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
        <p className="text-ui text-ink-3">Stored on this device only.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="anthropic-model">Model</Label>
        <Select
          id="anthropic-model"
          className="w-full"
          value={cfg.model}
          onValueChange={(model) => set({ model })}
          options={models}
        />
      </div>
    </div>
  )
}
