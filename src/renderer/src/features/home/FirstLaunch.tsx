import { ArrowRight, Check, Cpu, Palette, Plus, Sparkles, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Kbd } from '../../components/ui/kbd'
import { cn } from '../../lib/utils'
import { useSettings } from '../../state/settings-store'
import { openEngineSetup } from './onboarding-store'

/** Home with no projects yet (Figma 1.2 "First launch"). */
export function FirstLaunch({ onNewProject }: { onNewProject(): void }) {
  const n = useSettings((s) => s.settings.variantCount)
  const engineDone = useSettings((s) => !!s.settings.onboardingCompleted)
  const letters = 'ABCDEFGH'.slice(0, Math.min(n, 4)).split('')

  return (
    <div
      data-testid="first-launch"
      className="mx-auto flex max-w-[760px] flex-col items-center py-12 text-center"
    >
      <div
        aria-hidden
        className="relative flex gap-3 rounded-2xl border border-line bg-panel px-5 pt-4 pb-8"
      >
        {letters.map((l, i) => {
          const picked = i === 1
          return (
            <div key={l} className="flex flex-col items-start gap-1.5">
              <span
                className={cn(
                  'rounded-[4px] px-1.5 text-ui font-medium',
                  picked ? 'bg-brand text-brand-ink' : 'bg-panel-2 text-ink-2',
                )}
              >
                {l}
              </span>
              <div
                className={cn(
                  'flex h-[66px] w-[90px] flex-col gap-1.5 rounded-md border p-2',
                  picked ? 'border-brand bg-panel-2' : 'border-line bg-panel-2/60',
                )}
              >
                <span className={cn('h-1 w-1/2 rounded', picked ? 'bg-brand' : 'bg-line-strong')} />
                <span className="h-1 w-3/4 rounded bg-line-strong" />
                <span className="mt-auto h-4 w-full rounded bg-line" />
              </div>
            </div>
          )
        })}
        <span className="absolute right-3 bottom-2 rounded-[4px] bg-violet-500/15 px-1.5 text-ui text-violet-700 dark:text-violet-300">
          {n} variants
        </span>
      </div>

      <h1 className="mt-8 text-[28px] leading-9 font-semibold tracking-[-0.02em]">
        Design screens by talking
      </h1>
      <p className="mt-2 max-w-[520px] text-ui-lg text-ink-2">
        Describe a page and Variant draws it on an infinite canvas, in{' '}
        {n === 1 ? 'one option' : `${n} options`} to pick from. Click any element to make variants
        of just that part. Everything stays on your design system.
      </p>

      <div className="mt-8 grid w-full grid-cols-3 gap-3 text-left">
        <StepCard
          n={1}
          icon={Cpu}
          title="Link your AI engine"
          text="Use your Claude Code or Codex subscription, or an API key. It all runs on this computer."
          done={engineDone}
          active={!engineDone}
          action={
            <button
              type="button"
              onClick={openEngineSetup}
              className="inline-flex items-center gap-1 text-ui-md font-medium text-brand hover:underline"
            >
              {engineDone ? 'Change engine' : 'Connect engine'} <ArrowRight className="h-3 w-3" />
            </button>
          }
        />
        <StepCard
          n={2}
          icon={Palette}
          title="Set up a design system"
          text="A short interview picks colours, type, spacing and components, with options for each."
          foot="About 3 minutes"
        />
        <StepCard
          n={3}
          icon={Sparkles}
          title="Prompt your first page"
          text="Ask for a landing page, a pricing page or a whole flow. Pick a variant, then refine any part."
          foot={`${n} variants per prompt`}
          ai
        />
      </div>

      <div className="mt-8 flex gap-2">
        <Button variant="primary" size="lg" onClick={onNewProject} data-testid="new-project">
          <Plus className="h-4 w-4" /> New project
        </Button>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-ui-md text-ink-3">
        Or press <Kbd binding="mod+n" />
      </p>
    </div>
  )
}

function StepCard({
  n,
  icon: Icon,
  title,
  text,
  foot,
  action,
  active,
  done,
  ai,
}: {
  n: number
  icon: LucideIcon
  title: string
  text: string
  foot?: string
  action?: React.ReactNode
  active?: boolean
  done?: boolean
  ai?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-xl border bg-panel p-4',
        active ? 'border-brand' : 'border-line',
      )}
    >
      <div className="flex items-center justify-between">
        <span
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded-full text-ui font-semibold',
            done
              ? 'bg-ok text-white'
              : active
                ? 'bg-brand text-brand-ink'
                : 'bg-panel-2 text-ink-2',
          )}
        >
          {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : n}
        </span>
        <Icon
          className={cn('h-4 w-4', ai ? 'text-violet-600 dark:text-violet-300' : 'text-ink-3')}
        />
      </div>
      <div className="mt-3 text-ui-lg font-medium text-ink">{title}</div>
      <p className="mt-1.5 flex-1 text-ui-md text-ink-2">{text}</p>
      <div className="mt-3 text-ui text-ink-3">{action ?? foot}</div>
    </div>
  )
}
