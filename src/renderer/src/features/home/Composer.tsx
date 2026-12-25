import { useState } from 'react'
import {
  ArrowUp,
  Check,
  ChevronDown,
  Layers3,
  LayoutDashboard,
  PanelTop,
  Smartphone,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import type { ProviderId } from '@shared/types'
import { Chip } from '../../components/ui/badge'
import { Menu } from '../../components/ui/menu'
import { cn } from '../../lib/utils'
import { useSettings } from '../../state/settings-store'
import { ENGINE_INFO } from '../settings/options'

const SUGGESTIONS: { label: string; icon: LucideIcon; prompt: string }[] = [
  { label: 'Landing page', icon: PanelTop, prompt: 'A landing page for ' },
  {
    label: 'Mobile app onboarding',
    icon: Smartphone,
    prompt: 'Mobile app onboarding screens for ',
  },
  { label: 'Dashboard', icon: LayoutDashboard, prompt: 'An analytics dashboard for ' },
]
const ENGINES: ProviderId[] = ['claude-code', 'codex', 'anthropic', 'mock']

/** "What are we designing today?" (Figma 1.1). Sends the prompt into a new project. */
export function Composer({ onSubmit }: { onSubmit(prompt: string): void }) {
  const [text, setText] = useState('')
  const settings = useSettings((s) => s.settings)
  const statuses = useSettings((s) => s.providers)
  const update = useSettings((s) => s.update)
  const ready = (id: ProviderId) =>
    !!statuses.find((s) => s.id === id)?.available &&
    (id !== 'anthropic' || !!settings.providers.anthropic.apiKey)

  const submit = () => {
    const p = text.trim()
    if (!p) return
    onSubmit(p)
    setText('')
  }

  return (
    <div className="rounded-xl border border-line-strong bg-panel transition-colors focus-within:border-brand">
      <div className="flex gap-2.5 px-4 pt-3.5">
        <Sparkles
          aria-hidden
          className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300"
        />
        <textarea
          aria-label="Describe what to design"
          data-testid="home-composer"
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder="What are we designing today?"
          className="min-h-11 w-full resize-none bg-transparent text-ui-lg text-ink placeholder:text-ink-3 focus:outline-none"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 pt-1 pb-3">
        {SUGGESTIONS.map((s) => {
          const Icon = s.icon
          return (
            <Chip
              key={s.label}
              tone="ai"
              onClick={() => {
                setText(s.prompt)
                requestAnimationFrame(() => {
                  const ta = document.querySelector<HTMLTextAreaElement>(
                    '[data-testid="home-composer"]',
                  )
                  ta?.focus()
                  ta?.setSelectionRange(s.prompt.length, s.prompt.length)
                })
              }}
            >
              <Icon /> {s.label}
            </Chip>
          )
        })}
        <span className="flex-1" />
        <Menu
          align="end"
          trigger={(p) => (
            <button
              {...p}
              type="button"
              aria-label={`AI engine: ${ENGINE_INFO[settings.provider].name}`}
              className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-line-strong px-2.5 text-ui-md text-ink hover:bg-panel-hover"
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  ready(settings.provider) ? 'bg-ok' : 'bg-amber-400',
                )}
              />
              {ENGINE_INFO[settings.provider].name}
              <ChevronDown className="h-3 w-3 text-ink-3" />
            </button>
          )}
          items={ENGINES.map((id) => ({
            label: ENGINE_INFO[id].name,
            icon: settings.provider === id ? <Check /> : <span className="inline-block w-3.5" />,
            onSelect: () => void update({ provider: id }),
          }))}
        />
        <Menu
          align="end"
          trigger={(p) => (
            <button
              {...p}
              type="button"
              aria-label={`Variants per request: ${settings.variantCount}`}
              className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-line-strong px-2.5 text-ui-md text-ink hover:bg-panel-hover"
            >
              <Layers3 className="h-3.5 w-3.5 text-ink-2" />
              {settings.variantCount} {settings.variantCount === 1 ? 'variant' : 'variants'}
            </button>
          )}
          items={[1, 2, 3, 4, 6, 8].map((n) => ({
            label: `${n} ${n === 1 ? 'variant' : 'variants'}`,
            icon: settings.variantCount === n ? <Check /> : <span className="inline-block w-3.5" />,
            onSelect: () => void update({ variantCount: n }),
          }))}
        />
        <button
          type="button"
          aria-label="Start designing"
          disabled={!text.trim()}
          onClick={submit}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-brand-ink transition-colors hover:bg-brand/90 disabled:opacity-40"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
