import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Layers3,
  MousePointerClick,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react'
import type { ProviderId, ThemePreference } from '@shared/types'
import { Badge } from '../../components/ui/badge'
import { Button, IconButton } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { SegmentedControl } from '../../components/ui/segmented'
import { Spinner } from '../../components/ui/spinner'
import { cn } from '../../lib/utils'
import { getBridge } from '../../platform'
import { useSettings } from '../../state/settings-store'
import { ENGINE_INFO } from '../settings/options'
import { formatDuration, testProvider, type ProviderTestResult } from '../settings/provider-test'
import { TemplateCard } from './TemplateCard'
import { TEMPLATES, type ProjectTemplate } from './templates'

const ONBOARDING_STEPS = ['Welcome', 'AI engine', 'Variants', 'First project'] as const

const ENGINES: ProviderId[] = ['claude-code', 'codex', 'anthropic', 'mock']
const VARIANT_CHOICES = ['2', '3', '4', '6'] as const

/**
 * First-run setup, shown at the top of the projects page until it's finished
 * or skipped (`settings.onboardingCompleted`). It sits in the page rather than
 * over it, so New project and the rest of home keep working.
 */
export function Onboarding({ onStart }: { onStart(template: ProjectTemplate): void }) {
  const [step, setStep] = useState(0)
  const update = useSettings((s) => s.update)
  const finish = () => void update({ onboardingCompleted: true })

  return (
    <section
      aria-labelledby="onboarding-title"
      data-testid="onboarding"
      className="relative mb-10 overflow-hidden rounded-2xl border border-line bg-panel"
    >
      <div className="flex items-center gap-4 border-b border-line px-6 py-3">
        <ol className="flex flex-1 items-center gap-2" aria-label="Setup steps">
          {ONBOARDING_STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-2">
              <span
                aria-current={i === step ? 'step' : undefined}
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full text-ui font-semibold',
                  i < step && 'bg-brand text-brand-ink',
                  i === step && 'bg-brand/15 text-brand ring-1 ring-brand',
                  i > step && 'bg-panel-2 text-ink-3',
                )}
              >
                {i + 1}
              </span>
              <span className={cn('text-ui-md', i === step ? 'text-ink' : 'text-ink-3')}>
                {label}
              </span>
              {i < ONBOARDING_STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-line" />}
            </li>
          ))}
        </ol>
        <Button variant="ghost" size="sm" onClick={finish}>
          Skip setup
        </Button>
        <IconButton label="Close setup" size="sm" onClick={finish}>
          <X />
        </IconButton>
      </div>

      <div className="px-6 py-6">
        {step === 0 && <WelcomeStep />}
        {step === 1 && <EngineStep />}
        {step === 2 && <VariantsStep />}
        {step === 3 && (
          <StartStep
            onStart={(t) => {
              finish()
              onStart(t)
            }}
          />
        )}
      </div>

      {step < 3 && (
        <div className="flex items-center justify-between border-t border-line px-6 py-3">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
          <Button variant="primary" onClick={() => setStep((s) => s + 1)}>
            {step === 0 ? 'Set up Variant' : 'Continue'} <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
      {step === 3 && (
        <div className="flex items-center justify-between border-t border-line px-6 py-3">
          <Button variant="ghost" onClick={() => setStep(2)}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
          <Button onClick={finish}>Done, I'll look around</Button>
        </div>
      )}
    </section>
  )
}

function WelcomeStep() {
  const n = useSettings((s) => s.settings.variantCount)
  const steps = [
    {
      icon: Sparkles,
      title: 'Describe a page',
      text: 'Tell the AI what you need in the chat, or answer a few quick questions.',
    },
    {
      icon: Layers3,
      title: `Get ${n} directions`,
      text: 'Every request comes back as side-by-side variants on an infinite canvas.',
    },
    {
      icon: MousePointerClick,
      title: 'Pick, then refine anything',
      text: 'Select any element and ask for options for just that part, all on your design system.',
    },
  ]
  return (
    <div>
      <h2
        id="onboarding-title"
        className="text-[28px] leading-9 font-semibold tracking-[-0.02em] text-ink"
      >
        Welcome to Variant
      </h2>
      <p className="mt-1 text-ui-lg text-ink-2">
        Design screens with AI. Two minutes of setup and you're designing.
      </p>
      <div className="mt-6 grid grid-cols-3 gap-4">
        {steps.map((s, i) => {
          const Icon = s.icon
          return (
            <div key={s.title} className="rounded-xl bg-panel-2 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-ui text-ink-3">Step {i + 1}</span>
              </div>
              <div className="mt-3 text-ui-lg font-medium text-ink">{s.title}</div>
              <p className="mt-1 text-ui-md text-ink-2">{s.text}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

type TestState = { running: true } | ({ running: false } & ProviderTestResult)

function EngineStep() {
  const settings = useSettings((s) => s.settings)
  const statuses = useSettings((s) => s.providers)
  const update = useSettings((s) => s.update)
  const detect = useSettings((s) => s.detectProviders)
  const [test, setTest] = useState<TestState | null>(null)

  useEffect(() => {
    void detect()
  }, [detect])

  const choose = (id: ProviderId) => {
    setTest(null)
    void update((s) => ({
      ...s,
      provider: id,
      fallbackProvider: s.fallbackProvider === id ? undefined : s.fallbackProvider,
    }))
  }
  const run = async () => {
    setTest({ running: true })
    const r = await testProvider(getBridge(), settings.provider, useSettings.getState().settings)
    setTest({ running: false, ...r })
  }

  return (
    <div>
      <h2 id="onboarding-title" className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">
        Which AI should design for you?
      </h2>
      <p className="mt-1 text-ui-lg text-ink-2">
        Variant uses your own AI tools and logins. You can change this any time in Settings.
      </p>
      <div role="radiogroup" aria-label="AI engine" className="mt-5 grid grid-cols-2 gap-3">
        {ENGINES.map((id) => {
          const info = ENGINE_INFO[id]
          const status = statuses.find((s) => s.id === id)
          const selected = settings.provider === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => choose(id)}
              className={cn(
                'rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                selected ? 'border-brand bg-brand/5' : 'border-line hover:border-line-strong',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="text-ui-lg font-medium text-ink">{info.name}</span>
                {status?.available ? (
                  <Badge tone="success">Ready</Badge>
                ) : status ? (
                  <Badge>Not set up</Badge>
                ) : null}
              </div>
              <p className="mt-1 text-ui-md text-ink-2">{info.blurb}</p>
              {status && !status.available && status.detail && (
                <p className="mt-1 text-ui text-ink-3">{status.detail}</p>
              )}
            </button>
          )
        })}
      </div>

      {settings.provider === 'anthropic' && (
        <div className="mt-4 max-w-md space-y-1">
          <label htmlFor="onboarding-key" className="text-ui text-ink-2">
            Anthropic API key
          </label>
          <Input
            id="onboarding-key"
            type="password"
            autoComplete="off"
            className="font-mono"
            placeholder="sk-ant-…"
            value={settings.providers.anthropic.apiKey ?? ''}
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
          <p className="text-ui text-ink-3">Stored on this device only.</p>
        </div>
      )}

      <div className="mt-4 flex items-center gap-3">
        <Button onClick={() => void run()} disabled={test?.running}>
          {test?.running ? <Spinner className="h-3.5 w-3.5" label="Testing" /> : null}
          Test {ENGINE_INFO[settings.provider].name}
        </Button>
        {test && !test.running && (
          <span
            role="status"
            className={cn(
              'flex items-center gap-1.5 text-ui-md',
              test.ok ? 'text-ok' : 'text-danger',
            )}
          >
            {test.ok ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            {test.ok ? `Working, answered in ${formatDuration(test.ms)}` : test.error}
          </span>
        )}
      </div>
    </div>
  )
}

function VariantsStep() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const value = (VARIANT_CHOICES as readonly string[]).includes(String(settings.variantCount))
    ? (String(settings.variantCount) as (typeof VARIANT_CHOICES)[number])
    : '3'
  return (
    <div>
      <h2 id="onboarding-title" className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">
        How many directions per request?
      </h2>
      <p className="mt-1 text-ui-lg text-ink-2">
        More variants give you more to choose from and use more of your AI plan. Three is a good
        start.
      </p>
      <div className="mt-5 flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <span className="w-28 text-ui-lg text-ink">Variants</span>
          <SegmentedControl
            aria-label="Variants per request"
            value={value}
            onValueChange={(v) => void update({ variantCount: Number(v) })}
            options={VARIANT_CHOICES.map((v) => ({ value: v, label: v }))}
          />
        </div>
        <div className="flex gap-2" aria-hidden>
          {Array.from({ length: settings.variantCount }, (_, i) => (
            <div
              key={i}
              className="flex h-16 w-24 items-end rounded-lg border border-line-strong bg-panel-2 p-2 text-ui text-ink-3"
            >
              {'ABCDEFGH'[i]}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <span className="w-28 text-ui-lg text-ink">Theme</span>
          <SegmentedControl<ThemePreference>
            aria-label="Theme"
            value={settings.theme}
            onValueChange={(theme) => void update({ theme })}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
              { value: 'system', label: 'System' },
            ]}
          />
        </div>
      </div>
    </div>
  )
}

function StartStep({ onStart }: { onStart(t: ProjectTemplate): void }) {
  return (
    <div>
      <h2 id="onboarding-title" className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">
        Start your first project
      </h2>
      <p className="mt-1 text-ui-lg text-ink-2">
        Start blank to set up your own design system with a short interview, or open a template and
        start asking for pages right away.
      </p>
      <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
        {TEMPLATES.slice(0, 4).map((t) => (
          <TemplateCard key={t.id} template={t} compact onUse={() => onStart(t)} />
        ))}
      </div>
    </div>
  )
}
