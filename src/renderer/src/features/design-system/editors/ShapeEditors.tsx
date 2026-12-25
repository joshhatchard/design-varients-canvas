import {
  sanitizeClassList,
  COMPONENT_CLASSES,
  COMPONENT_KEYS,
  COMPONENT_LABELS,
  DEFAULT_COMPONENTS,
} from '@shared/design-system/components'
import { safeLength, safeShadow } from '@shared/design-system/normalize'
import { COMPONENT_SPECIMEN } from '@shared/design-system/samples'
import type { ComponentStyles, DesignTokens, RadiusTokens, ShadowTokens } from '@shared/types'
import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Textarea } from '../../../components/ui/input'
import { patchTokens } from '../actions'
import { ScreenPreview } from '../ScreenPreview'
import { CommitInput, Row, SectionTitle, Segmented, Slider } from './fields'

const px = (v: string) => (v.endsWith('rem') ? parseFloat(v) * 16 : parseFloat(v) || 0)

/* ---------------- Spacing ---------------- */

const STEPS = [1, 2, 3, 4, 6, 8, 12, 16, 24]

export function SpacingEditor({ tokens }: { tokens: DesignTokens }) {
  const { unit, density } = tokens.spacing
  return (
    <div>
      <SectionTitle>Spacing</SectionTitle>
      <Row label="Base unit" hint="Tailwind spacing unit: p-4 = 4 units">
        <Slider
          label="Base unit"
          value={unit}
          min={2}
          max={8}
          step={0.5}
          onChange={(v) => patchTokens((t) => void (t.spacing.unit = v))}
          format={(v) => `${v}px`}
        />
      </Row>
      <Row label="Density" hint="Steers how tightly the AI lays out new screens">
        <Segmented
          label="Density"
          value={density}
          onChange={(v) => patchTokens((t) => void (t.spacing.density = v))}
          options={[
            { value: 'compact', label: 'Compact' },
            { value: 'comfortable', label: 'Comfortable' },
            { value: 'spacious', label: 'Spacious' },
          ]}
        />
      </Row>
      <SectionTitle>Scale</SectionTitle>
      <div className="space-y-1">
        {STEPS.map((s) => (
          <div key={s} className="flex items-center gap-3 text-ui text-ink-3">
            <span className="w-12 font-mono">p-{s}</span>
            <span
              className="h-3 rounded-sm bg-brand/60"
              style={{ width: Math.min(320, s * unit) }}
            />
            <span className="font-mono tabular-nums">{s * unit}px</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------------- Radius ---------------- */

const RADIUS_PRESETS: { label: string; values: RadiusTokens }[] = [
  { label: 'Sharp', values: { sm: '0px', md: '0px', lg: '0px', xl: '0px', full: '9999px' } },
  { label: 'Subtle', values: { sm: '3px', md: '5px', lg: '8px', xl: '12px', full: '9999px' } },
  { label: 'Soft', values: { sm: '6px', md: '10px', lg: '14px', xl: '20px', full: '9999px' } },
  { label: 'Round', values: { sm: '10px', md: '16px', lg: '24px', xl: '32px', full: '9999px' } },
]

export function RadiusEditor({ tokens }: { tokens: DesignTokens }) {
  const keys = ['sm', 'md', 'lg', 'xl'] as const
  return (
    <div>
      <SectionTitle>Presets</SectionTitle>
      <div className="grid grid-cols-4 gap-1.5">
        {RADIUS_PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => patchTokens((t) => void (t.radius = { ...p.values }))}
            className="flex flex-col items-center gap-1.5 rounded-md bg-panel-2 p-2 text-ui text-ink-2 hover:bg-panel-hover"
          >
            <span
              className="h-8 w-12 border-2 border-ink-3"
              style={{ borderRadius: p.values.md }}
            />
            {p.label}
          </button>
        ))}
      </div>
      <SectionTitle>Steps</SectionTitle>
      {keys.map((k) => (
        <Row key={k} label={`rounded-${k}`}>
          <Slider
            label={`rounded-${k}`}
            value={px(tokens.radius[k])}
            min={0}
            max={48}
            onChange={(v) => patchTokens((t) => void (t.radius[k] = `${v}px`))}
            format={(v) => `${v}px`}
          />
          <span
            className="h-6 w-8 shrink-0 border-2 border-ink-2"
            style={{ borderRadius: tokens.radius[k] }}
          />
        </Row>
      ))}
      <Row label="rounded-full" hint="Pills and avatars. Set to 0px for a fully square system.">
        <CommitInput
          label="rounded-full"
          mono
          value={tokens.radius.full}
          className="w-24"
          onCommit={(v) => {
            const len = safeLength(v)
            if (len) patchTokens((t) => void (t.radius.full = len))
          }}
        />
      </Row>
    </div>
  )
}

/* ---------------- Shadows ---------------- */

const SHADOW_PRESETS: { label: string; values: ShadowTokens }[] = [
  { label: 'None', values: { sm: 'none', md: 'none', lg: 'none' } },
  {
    label: 'Soft',
    values: {
      sm: '0 1px 2px rgb(0 0 0 / 0.06)',
      md: '0 4px 12px rgb(0 0 0 / 0.08)',
      lg: '0 16px 40px rgb(0 0 0 / 0.12)',
    },
  },
  {
    label: 'Crisp',
    values: {
      sm: '0 0 0 1px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.08)',
      md: '0 0 0 1px rgb(0 0 0 / 0.06), 0 4px 8px rgb(0 0 0 / 0.1)',
      lg: '0 0 0 1px rgb(0 0 0 / 0.06), 0 12px 24px rgb(0 0 0 / 0.14)',
    },
  },
  {
    label: 'Hard',
    values: { sm: '2px 2px 0 rgb(0 0 0)', md: '4px 4px 0 rgb(0 0 0)', lg: '8px 8px 0 rgb(0 0 0)' },
  },
]

const shadowSpecimen = `<main class="grid min-h-screen grid-cols-3 gap-10 bg-background p-12 font-sans text-foreground">
  <div class="rounded-lg bg-surface p-6 text-surface-foreground shadow-sm"><div class="font-semibold">shadow-sm</div><p class="mt-2 text-sm text-muted-foreground">Inputs, small cards</p></div>
  <div class="rounded-lg bg-surface p-6 text-surface-foreground shadow-md"><div class="font-semibold">shadow-md</div><p class="mt-2 text-sm text-muted-foreground">Cards, menus</p></div>
  <div class="rounded-lg bg-surface p-6 text-surface-foreground shadow-lg"><div class="font-semibold">shadow-lg</div><p class="mt-2 text-sm text-muted-foreground">Dialogs, popovers</p></div>
  <div class="col-span-3 flex items-center gap-4"><span class="rounded-sm border border-border bg-background px-3 py-2 text-sm">rounded-sm</span><span class="rounded-md border border-border bg-background px-3 py-2 text-sm">rounded-md</span><span class="rounded-lg border border-border bg-background px-3 py-2 text-sm">rounded-lg</span><span class="rounded-xl border border-border bg-background px-3 py-2 text-sm">rounded-xl</span><span class="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground">rounded-full</span></div>
</main>`

export function ShadowEditor({ tokens }: { tokens: DesignTokens }) {
  const keys = ['sm', 'md', 'lg'] as const
  return (
    <div>
      <SectionTitle>Presets</SectionTitle>
      <div className="grid grid-cols-4 gap-1.5">
        {SHADOW_PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => patchTokens((t) => void (t.shadows = { ...p.values }))}
            className="rounded-md bg-panel-2 p-2 text-ui text-ink-2 hover:bg-panel-hover"
          >
            {p.label}
          </button>
        ))}
      </div>
      <SectionTitle>Levels</SectionTitle>
      {keys.map((k) => (
        <Row key={k} label={`shadow-${k}`}>
          <CommitInput
            label={`shadow-${k}`}
            mono
            value={tokens.shadows[k]}
            className="flex-1"
            onCommit={(v) => {
              const s = safeShadow(v)
              if (s) patchTokens((t) => void (t.shadows[k] = s))
            }}
          />
        </Row>
      ))}
      <SectionTitle>Preview</SectionTitle>
      <ScreenPreview
        html={shadowSpecimen}
        tokens={tokens}
        width={900}
        height={420}
        displayWidth={480}
      />
    </div>
  )
}

/* ---------------- Components ---------------- */

export function ComponentEditor({ tokens }: { tokens: DesignTokens }) {
  const comps = tokens.components ?? DEFAULT_COMPONENTS
  return (
    <div>
      <p className="mb-3 text-ui-md text-ink-2">
        Recipes are Tailwind classes using your tokens. Screens that use these classes restyle when
        you change them. Unknown classes are dropped so they can never break a screen.
      </p>
      <ScreenPreview
        html={COMPONENT_SPECIMEN}
        tokens={tokens}
        width={720}
        height={420}
        displayWidth={480}
      />
      {COMPONENT_KEYS.map((k) => (
        <RecipeField key={k} k={k} value={comps[k]} colors={Object.keys(tokens.colors)} />
      ))}
    </div>
  )
}

function RecipeField({
  k,
  value,
  colors,
}: {
  k: keyof ComponentStyles
  value: string
  colors: string[]
}) {
  const [draft, setDraft] = useState(value)
  const [prev, setPrev] = useState(value)
  if (prev !== value) {
    setPrev(value)
    setDraft(value)
  }
  const { dropped } = sanitizeClassList(draft, colors)
  const commit = () => {
    if (draft !== value)
      patchTokens(
        (t) => void (t.components = { ...DEFAULT_COMPONENTS, ...t.components, [k]: draft }),
      )
  }
  return (
    <section>
      <SectionTitle
        action={
          value !== DEFAULT_COMPONENTS[k] && (
            <button
              className="flex items-center gap-1 text-ui text-ink-3 hover:text-ink"
              onClick={() =>
                patchTokens(
                  (t) =>
                    void (t.components = {
                      ...DEFAULT_COMPONENTS,
                      ...t.components,
                      [k]: DEFAULT_COMPONENTS[k],
                    }),
                )
              }
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          )
        }
      >
        {COMPONENT_LABELS[k]}{' '}
        <span className="font-mono normal-case text-ink-3">.{COMPONENT_CLASSES[k]}</span>
      </SectionTitle>
      <Textarea
        aria-label={`${COMPONENT_LABELS[k]} classes`}
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        className="font-mono text-ui"
      />
      {dropped.length > 0 && (
        <div role="alert" className="mt-1 text-ui text-danger">
          Not allowed, will be dropped: {dropped.join(' ')}
        </div>
      )}
    </section>
  )
}
