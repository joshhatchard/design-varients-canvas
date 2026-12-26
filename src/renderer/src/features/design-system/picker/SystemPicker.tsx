import { RefreshCw, Sparkles } from 'lucide-react'
import { getPreset } from '@shared/design-system/presets'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { Spinner } from '../../../components/ui/spinner'
import { cn } from '../../../lib/utils'
import { OptionCard } from './OptionCard'
import { PaletteDots } from './PaletteDots'
import { usePicker } from './picker-store'
import { FlowHeader } from './FlowHeader'

const SUGGESTIONS = ['Calm fintech', 'Playful consumer app', 'Warm and editorial', 'Dark dev tool']
const PRESET_IDS = ['neutral', 'midnight', 'editorial', 'playful', 'earthy', 'brutalist']

/**
 * New design system, step 1: say how it should feel (optional), get three
 * clearly different systems, each shown on the same small dashboard. Pick one
 * to fine-tune it.
 */
export function SystemPicker() {
  const prompt = usePicker((s) => s.prompt)
  const status = usePicker((s) => s.status)
  const options = usePicker((s) => s.options)
  const error = usePicker((s) => s.error)
  const { setPrompt, generate, choose, choosePreset, close } = usePicker.getState()
  const busy = status === 'generating'

  return (
    <div>
      <FlowHeader onBack={close} backLabel="Design systems" title="New design system" />

      <section className="mx-auto mt-10 max-w-[640px] text-center">
        <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em] text-ink">
          What should it feel like?
        </h1>
        <p className="mt-2 text-ui-lg text-ink-2">
          A few words is plenty. You&rsquo;ll get three directions to choose from, then fine-tune
          the one you like.
        </p>
        <form
          className="mt-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void generate()
          }}
        >
          <Input
            aria-label="Describe the feel"
            placeholder="e.g. calm fintech, playful kids app, dark dev tool"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="h-10 text-ui-lg"
          />
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="h-10 px-4"
            disabled={busy}
            data-testid="generate-systems"
          >
            <Sparkles className="h-4 w-4" />
            {status === 'ready' ? 'Try 3 more' : 'Show me 3'}
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setPrompt(s)}
              className={cn(
                'h-7 rounded-full border px-3 text-ui-md transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                prompt === s
                  ? 'border-brand text-ink'
                  : 'border-line text-ink-2 hover:border-line-strong hover:text-ink',
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Options" aria-busy={busy} className="mt-12">
        {busy && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="flex aspect-[4/3.6] flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-panel text-ui-lg text-ink-3"
              >
                <Spinner />
                Designing option {n}…
              </div>
            ))}
          </div>
        )}
        {status === 'ready' && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-6">
            {options.map((o) => (
              <OptionCard
                key={o.id}
                label={o.label}
                rationale={o.rationale}
                tokens={o.tokens}
                onUse={() => choose(o.id)}
              />
            ))}
          </div>
        )}
        {status === 'error' && (
          <div
            role="alert"
            className="mx-auto max-w-[640px] rounded-xl border border-line bg-panel p-5 text-center"
          >
            <div className="text-ui-lg font-medium text-ink">Couldn&rsquo;t design options</div>
            <p className="mt-1 text-ui-md text-ink-2">{error}</p>
            <Button className="mt-4" onClick={() => void generate()}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
          </div>
        )}
      </section>

      {!busy && (
        <section className="mx-auto mt-14 max-w-[760px]">
          <div className="mb-3 text-center text-ui-md text-ink-3">Or start from a preset</div>
          <div className="flex flex-wrap justify-center gap-2">
            {PRESET_IDS.map((id) => {
              const p = getPreset(id)
              if (!p) return null
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => choosePreset(id)}
                  title={p.description}
                  className="flex h-9 items-center gap-2.5 rounded-lg border border-line bg-panel pr-3.5 pl-2.5 text-ui-md text-ink-2 transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <PaletteDots tokens={p.tokens} />
                  {p.name}
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
