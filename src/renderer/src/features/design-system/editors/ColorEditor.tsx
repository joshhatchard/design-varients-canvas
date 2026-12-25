import { contrastRatio, ensureContrast, mix } from '@shared/design-system/color'
import { paletteFrom } from '@shared/design-system/presets'
import type { DesignTokens } from '@shared/types'
import { Plus, Trash2, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../../components/ui/button'
import { patchTokens } from '../actions'
import { ColorField, CommitInput, ContrastBadge, Row, SectionTitle, Segmented } from './fields'

const GROUPS: { title: string; pairs: [string, string | null][] }[] = [
  {
    title: 'Brand',
    pairs: [
      ['primary', 'primary-foreground'],
      ['accent', 'accent-foreground'],
      ['secondary', 'secondary-foreground'],
    ],
  },
  {
    title: 'Surfaces',
    pairs: [
      ['background', 'foreground'],
      ['surface', 'surface-foreground'],
      ['muted', 'muted-foreground'],
      ['border', null],
      ['ring', null],
    ],
  },
  {
    title: 'Status',
    pairs: [
      ['destructive', 'destructive-foreground'],
      ['success', null],
      ['warning', null],
    ],
  },
]

const CORE = new Set(GROUPS.flatMap((g) => g.pairs.flat()).filter(Boolean) as string[])

/** Colour editor: semantic pairs with live contrast, dark-mode overrides, custom colours. */
export function ColorEditor({ tokens }: { tokens: DesignTokens }) {
  const [mode, setMode] = useState<'light' | 'dark'>('light')
  const [newName, setNewName] = useState('')
  const dark = mode === 'dark'
  const palette = dark ? { ...tokens.colors, ...tokens.darkColors } : tokens.colors
  const extras = Object.keys(tokens.colors).filter((k) => !CORE.has(k))

  const set = (name: string, value: string) =>
    patchTokens((t) => {
      if (dark) t.darkColors = { ...t.darkColors, [name]: value }
      else t.colors[name] = value
    })

  const fixPair = (bg: string, fg: string) =>
    set(fg, ensureContrast(palette[fg]!, palette[bg]!, 4.5))

  const generateDark = () =>
    patchTokens((t) => {
      t.darkColors = paletteFrom({
        background: '#0b0c10',
        foreground: '#ececf1',
        primary: t.colors.primary,
        accent: t.colors.accent,
        surface: '#15171d',
      })
    })

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Segmented
          label="Colour mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark overrides' },
          ]}
        />
      </div>
      {dark && (
        <div className="mb-3 flex items-center justify-between rounded-md bg-panel-2 p-2 text-ui-md text-ink-2">
          <span>
            {tokens.darkColors
              ? 'Dark mode applies under a .dark class.'
              : 'No dark mode yet. Start from your brand colours.'}
          </span>
          <div className="flex gap-1">
            <Button size="sm" onClick={generateDark}>
              <Wand2 className="h-3 w-3" /> {tokens.darkColors ? 'Regenerate' : 'Generate'}
            </Button>
            {tokens.darkColors && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => patchTokens((t) => delete t.darkColors)}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      )}
      {GROUPS.map((g) => (
        <section key={g.title}>
          <SectionTitle>{g.title}</SectionTitle>
          <div className="space-y-1.5">
            {g.pairs.map(([bg, fg]) => (
              <div key={bg} className="rounded-md bg-panel-2/50 p-2">
                <Row label={bg}>
                  <ColorField
                    name={bg}
                    value={palette[bg] ?? '#000000'}
                    onChange={(v) => set(bg, v)}
                  />
                </Row>
                {fg && (
                  <Row label={fg}>
                    <ColorField
                      name={fg}
                      value={palette[fg] ?? '#ffffff'}
                      onChange={(v) => set(fg, v)}
                    />
                    <ContrastBadge fg={palette[fg] ?? '#fff'} bg={palette[bg] ?? '#000'} />
                    {fg && palette[fg] && palette[bg] && (
                      <FixButton bg={palette[bg]} fg={palette[fg]} onFix={() => fixPair(bg, fg)} />
                    )}
                  </Row>
                )}
                {bg === 'background' && (
                  <Row label="muted text">
                    <span className="text-ui text-ink-3">muted-foreground on background</span>
                    <ContrastBadge fg={palette['muted-foreground']!} bg={palette.background!} />
                  </Row>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      {!dark && (
        <section>
          <SectionTitle>Custom colours</SectionTitle>
          <div className="space-y-1.5">
            {extras.map((name) => (
              <Row key={name} label={name}>
                <ColorField
                  name={name}
                  value={tokens.colors[name]!}
                  onChange={(v) => set(name, v)}
                />
                <span className="font-mono text-ui text-ink-3">bg-{name}</span>
                <button
                  aria-label={`Remove ${name}`}
                  className="ml-auto text-ink-3 hover:text-danger"
                  onClick={() => patchTokens((t) => void delete t.colors[name])}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </Row>
            ))}
            <div className="flex items-center gap-2">
              <CommitInput
                label="New colour name"
                placeholder="e.g. brand-2, chart-1"
                value={newName}
                onCommit={setNewName}
                className="flex-1"
              />
              <Button
                size="sm"
                disabled={!/^[a-z][a-z0-9-]{0,31}$/.test(newName) || newName in tokens.colors}
                onClick={() => {
                  set(newName, mix(tokens.colors.primary, tokens.colors.accent, 0.5))
                  setNewName('')
                }}
              >
                <Plus className="h-3 w-3" /> Add
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

function FixButton({ bg, fg, onFix }: { bg: string; fg: string; onFix: () => void }) {
  if (contrastRatio(fg, bg) >= 4.5) return null
  return (
    <button className="text-ui text-brand hover:underline" onClick={onFix}>
      Fix
    </button>
  )
}
