import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import {
  accentChoices,
  accentOf,
  BODY_FONTS,
  fontChoices,
  HEADING_FONTS,
  RADIUS_STEPS,
  radiusStep,
  SPACING_STEPS,
  spacingStep,
  withAccent,
  withFonts,
  withRadius,
  withSpacing,
  type Appearance,
} from '@shared/design-system/tune'
import type { DesignTokens } from '@shared/types'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Select } from '../../../components/ui/select'
import { cn } from '../../../lib/utils'

/**
 * The five controls most people need: fonts, spacing, corner radius, accent
 * colour, and a light/dark preview. Each one is a token transform from
 * shared/design-system/tune.ts.
 */
export function TuneControls({
  tokens,
  ownAccent,
  appearance,
  onChange,
  onAppearance,
}: {
  tokens: DesignTokens
  /** The system's accent when tuning started, offered first. */
  ownAccent: string
  appearance: Appearance
  onChange(edit: (t: DesignTokens) => DesignTokens): void
  onAppearance(a: Appearance): void
}) {
  const fonts = tokens.typography.fonts
  const accent = accentOf(tokens)
  return (
    <div className="flex flex-col gap-7">
      <Control label="Heading font">
        <Select
          aria-label="Heading font"
          className="w-full"
          value={fonts.display.family}
          onValueChange={(heading) => onChange((t) => withFonts(t, { heading }))}
          options={fontChoices(HEADING_FONTS, fonts.display.family).map((f) => ({
            value: f.family,
            label: `${f.family} · ${f.note}`,
          }))}
        />
      </Control>
      <Control label="Body font">
        <Select
          aria-label="Body font"
          className="w-full"
          value={fonts.sans.family}
          onValueChange={(body) => onChange((t) => withFonts(t, { body }))}
          options={fontChoices(BODY_FONTS, fonts.sans.family).map((f) => ({
            value: f.family,
            label: `${f.family} · ${f.note}`,
          }))}
        />
      </Control>
      <Control label="Spacing">
        <SegmentedControl
          aria-label="Spacing"
          className="w-full"
          value={spacingStep(tokens)}
          onValueChange={(step) => onChange((t) => withSpacing(t, step))}
          options={SPACING_STEPS.map((s) => ({ value: s.value, label: s.label }))}
        />
      </Control>
      <Control label="Corner radius">
        <SegmentedControl
          aria-label="Corner radius"
          className="w-full"
          value={radiusStep(tokens)}
          onValueChange={(step) => onChange((t) => withRadius(t, step))}
          options={RADIUS_STEPS.map((s) => ({ value: s.value, label: s.label }))}
        />
      </Control>
      <Control label="Accent colour">
        <div role="radiogroup" aria-label="Accent colour" className="grid grid-cols-6 gap-2">
          {accentChoices(ownAccent).map((c) => {
            const selected = c === accent
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={c}
                title={c}
                onClick={() => onChange((t) => withAccent(t, c))}
                className={cn(
                  'flex aspect-square items-center justify-center rounded-full text-white transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                  selected && 'ring-2 ring-ink ring-offset-2 ring-offset-app',
                )}
                style={{ background: c, boxShadow: 'inset 0 0 0 1px rgb(127 127 127 / 0.3)' }}
              >
                {selected && <Check className="h-3.5 w-3.5 mix-blend-difference" />}
              </button>
            )
          })}
        </div>
      </Control>
      <Control label="Preview in">
        <SegmentedControl<Appearance>
          aria-label="Preview appearance"
          className="w-full"
          value={appearance}
          onValueChange={onAppearance}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Control>
    </div>
  )
}

function Control({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-ui-md font-medium text-ink-2">{label}</div>
      {children}
    </div>
  )
}
