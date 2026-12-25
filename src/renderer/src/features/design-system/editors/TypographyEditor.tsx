import { GOOGLE_FONTS, SCALE_RATIOS } from '@shared/design-system/fonts'
import type { DesignTokens, FontToken } from '@shared/types'
import { useId } from 'react'
import { patchTokens } from '../actions'
import { ScreenPreview } from '../ScreenPreview'
import { specimenHtml } from './specimens'
import { CommitInput, Row, SectionTitle, Slider } from './fields'

type Role = keyof DesignTokens['typography']['fonts']
const ROLES: { role: Role; label: string; hint: string }[] = [
  { role: 'display', label: 'Headings', hint: 'font-display' },
  { role: 'sans', label: 'Body', hint: 'font-sans' },
  { role: 'mono', label: 'Mono', hint: 'font-mono' },
]
const WEIGHTS = [300, 400, 500, 600, 700, 800]
const GOOGLE_NAMES = new Set(GOOGLE_FONTS.map((f) => f.family.toLowerCase()))

/** Fonts (Google Fonts), base size, scale ratio, line height and heading tracking, with a live type specimen. */
export function TypographyEditor({ tokens }: { tokens: DesignTokens }) {
  const ty = tokens.typography
  const listId = useId()
  const setFont = (role: Role, patch: Partial<FontToken>) =>
    patchTokens((t) => {
      const next = { ...t.typography.fonts[role], ...patch }
      if (patch.family !== undefined) {
        if (GOOGLE_NAMES.has(patch.family.toLowerCase()) || t.typography.fonts[role].googleFont)
          next.googleFont = patch.family
      }
      t.typography.fonts[role] = next
    })

  return (
    <div>
      <datalist id={listId}>
        {GOOGLE_FONTS.map((f) => (
          <option key={f.family} value={f.family}>
            {f.category}
          </option>
        ))}
      </datalist>
      <SectionTitle>Fonts</SectionTitle>
      <div className="space-y-2">
        {ROLES.map(({ role, label, hint }) => {
          const f = ty.fonts[role]
          return (
            <div key={role} className="rounded-md bg-panel-2/50 p-2">
              <Row label={label} hint={hint}>
                <FontInput
                  listId={listId}
                  value={f.family}
                  label={`${label} font`}
                  onCommit={(family) => setFont(role, { family })}
                />
                <label
                  className="flex items-center gap-1 text-ui text-ink-3"
                  title="Load from Google Fonts"
                >
                  <input
                    type="checkbox"
                    checked={!!f.googleFont}
                    onChange={(e) =>
                      setFont(role, { googleFont: e.target.checked ? f.family : undefined })
                    }
                  />
                  Google
                </label>
              </Row>
              <div className="mt-1 flex flex-wrap gap-1 pl-[124px]">
                {WEIGHTS.map((w) => {
                  const on = (f.weights ?? [400, 700]).includes(w)
                  return (
                    <button
                      key={w}
                      aria-pressed={on}
                      onClick={() =>
                        setFont(role, {
                          weights: on
                            ? (f.weights ?? [400, 700]).filter((x) => x !== w)
                            : [...(f.weights ?? [400, 700]), w].sort((a, b) => a - b),
                        })
                      }
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${on ? 'bg-brand/20 text-brand' : 'bg-panel-2 text-ink-3'}`}
                    >
                      {w}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <SectionTitle>Scale</SectionTitle>
      <div className="space-y-1">
        <Row label="Base size">
          <Slider
            label="Base size"
            value={ty.baseSize}
            min={12}
            max={22}
            onChange={(v) => patchTokens((t) => void (t.typography.baseSize = v))}
            format={(v) => `${v}px`}
          />
        </Row>
        <Row label="Scale ratio">
          <select
            aria-label="Scale ratio"
            value={SCALE_RATIOS.some((r) => r.value === ty.scaleRatio) ? ty.scaleRatio : ''}
            onChange={(e) =>
              patchTokens((t) => void (t.typography.scaleRatio = Number(e.target.value)))
            }
            className="h-7 flex-1 rounded-[5px] bg-panel-2 px-2 text-ui-md text-ink"
          >
            {!SCALE_RATIOS.some((r) => r.value === ty.scaleRatio) && (
              <option value="">Custom ({ty.scaleRatio})</option>
            )}
            {SCALE_RATIOS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Line height">
          <Slider
            label="Line height"
            value={ty.lineHeight}
            min={1.1}
            max={2}
            step={0.05}
            onChange={(v) => patchTokens((t) => void (t.typography.lineHeight = v))}
            format={(v) => v.toFixed(2)}
          />
        </Row>
        <Row label="Heading tracking">
          <Slider
            label="Heading tracking"
            value={ty.headingTracking}
            min={-0.06}
            max={0.06}
            step={0.005}
            onChange={(v) => patchTokens((t) => void (t.typography.headingTracking = v))}
            format={(v) => `${v.toFixed(3)}em`}
          />
        </Row>
      </div>
      <SectionTitle>Specimen</SectionTitle>
      <ScreenPreview
        html={specimenHtml(tokens)}
        tokens={tokens}
        width={1000}
        height={820}
        displayWidth={480}
      />
    </div>
  )
}

function FontInput({
  value,
  onCommit,
  listId,
  label,
}: {
  value: string
  onCommit: (v: string) => void
  listId: string
  label: string
}) {
  return (
    <span className="flex-1">
      <CommitInput
        label={label}
        value={value}
        onCommit={onCommit}
        list={listId}
        className="w-full"
      />
    </span>
  )
}
