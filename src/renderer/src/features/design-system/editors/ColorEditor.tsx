import { contrastGrade, contrastRatio, ensureContrast, mix } from '@shared/design-system/color'
import { COLOR_USE } from '@shared/design-system/designmd'
import { paletteFrom } from '@shared/design-system/presets'
import type { DesignTokens } from '@shared/types'
import { ChevronRight, Info, Moon, Plus, Trash2, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button } from '../../../components/ui'
import { cn } from '../../../lib/utils'
import { patchTokens } from '../actions'
import { useTokenUsage } from '../usePreviewScreens'
import { ColorField, CommitInput } from './fields'

const ORDER = [
  'primary',
  'primary-foreground',
  'accent',
  'accent-foreground',
  'secondary',
  'secondary-foreground',
  'background',
  'foreground',
  'surface',
  'surface-foreground',
  'muted',
  'muted-foreground',
  'border',
  'ring',
  'destructive',
  'destructive-foreground',
  'success',
  'warning',
]

type Check = { kind: 'ratio'; fg: string; bg: string } | { kind: 'label'; text: string }

/** What a colour's contrast badge measures (frame 2.1's Contrast column). */
function checkFor(name: string, c: Record<string, string>): Check {
  if (name === 'background') return { kind: 'label', text: 'Base' }
  if (name === 'border' || name === 'ring') return { kind: 'label', text: 'Non-text' }
  if (name === 'foreground' || name === 'muted-foreground')
    return { kind: 'ratio', fg: c[name]!, bg: c.background! }
  if (name.endsWith('-foreground')) {
    const base = name.slice(0, -'-foreground'.length)
    if (c[base]) return { kind: 'ratio', fg: c[name]!, bg: c[base]! }
  }
  if (c[`${name}-foreground`]) return { kind: 'ratio', fg: c[`${name}-foreground`]!, bg: c[name]! }
  return { kind: 'ratio', fg: c[name]!, bg: c.background! }
}

function ContrastCell({ check, onFix }: { check: Check; onFix?: () => void }) {
  if (check.kind === 'label') return <Badge>{check.text}</Badge>
  const ratio = contrastRatio(check.fg, check.bg)
  const grade = contrastGrade(ratio)
  return (
    <span className="flex items-center gap-1.5">
      <Badge
        tone={grade === 'fail' ? 'danger' : grade === 'AA large' ? 'warning' : 'success'}
        title={`${ratio.toFixed(2)}:1`}
      >
        {grade === 'fail' ? 'Fails' : grade} {ratio.toFixed(1)}:1
      </Badge>
      {grade === 'fail' && onFix && (
        <button className="text-ui text-brand hover:underline" onClick={onFix}>
          Fix
        </button>
      )}
    </span>
  )
}

/**
 * Colour tokens as a table: light and dark values, contrast for each pair and
 * how many layers use it. Every edit restyles every screen.
 */
export function ColorEditor({ tokens }: { tokens: DesignTokens }) {
  const usage = useTokenUsage()
  const [newName, setNewName] = useState('')
  const c = tokens.colors
  const dark = { ...c, ...tokens.darkColors }
  const names = [
    ...ORDER.filter((n) => n in c),
    ...Object.keys(c).filter((n) => !ORDER.includes(n)),
  ]
  const failing = names.filter((n) => {
    const ch = checkFor(n, c)
    return ch.kind === 'ratio' && n.endsWith('foreground') && contrastRatio(ch.fg, ch.bg) < 4.5
  })

  const setLight = (name: string, v: string) => patchTokens((t) => void (t.colors[name] = v))
  const setDark = (name: string, v: string) =>
    patchTokens((t) => void (t.darkColors = { ...t.darkColors, [name]: v }))
  const fix = (name: string) => {
    const ch = checkFor(name, c)
    if (ch.kind !== 'ratio') return
    const fgName =
      name.endsWith('-foreground') || name === 'foreground' ? name : `${name}-foreground`
    setLight(fgName, ensureContrast(ch.fg, ch.bg, 4.5))
  }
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
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="grid h-9 grid-cols-[minmax(180px,1.6fr)_1fr_1fr_1fr_70px] items-center gap-2 border-b border-line bg-panel-2/40 px-3 text-ui-md text-ink-2">
          <span>Token</span>
          <span>Light</span>
          <span className="flex items-center gap-1.5">
            Dark
            {tokens.darkColors ? (
              <button
                className="text-ui text-ink-3 hover:text-ink"
                title="Remove dark mode"
                onClick={() => patchTokens((t) => delete t.darkColors)}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            ) : (
              <button
                className="flex items-center gap-1 text-ui text-brand hover:underline"
                onClick={generateDark}
              >
                <Moon className="h-3 w-3" /> Generate
              </button>
            )}
          </span>
          <span>Contrast</span>
          <span className="text-right">Usage</span>
        </div>
        {names.map((name) => {
          const n = usage?.colors[name] ?? 0
          return (
            <div
              key={name}
              className="group grid min-h-11 grid-cols-[minmax(180px,1.6fr)_1fr_1fr_1fr_70px] items-center gap-2 border-b border-line px-3 py-1 last:border-0 hover:bg-panel-2/40"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-6 w-6 shrink-0 rounded-[5px] border border-line"
                  style={{ background: c[name] }}
                />
                <span className="min-w-0">
                  <span className="block truncate font-mono text-ui-md text-ink">{name}</span>
                  <span className="block truncate text-ui text-ink-3">
                    {COLOR_USE[name] ?? 'Custom colour'}
                  </span>
                </span>
              </span>
              <ColorField name={name} value={c[name]!} onChange={(v) => setLight(name, v)} />
              <span className={cn(!tokens.darkColors?.[name] && 'opacity-50')}>
                <ColorField
                  name={`${name} dark`}
                  value={dark[name]!}
                  onChange={(v) => setDark(name, v)}
                />
              </span>
              <ContrastCell check={checkFor(name, c)} onFix={() => fix(name)} />
              <span className="flex items-center justify-end gap-1 text-ui text-ink-3">
                {n > 0 ? `used ${n}×` : '—'}
                {!ORDER.includes(name) ? (
                  <button
                    aria-label={`Remove ${name}`}
                    className="opacity-0 hover:text-danger group-hover:opacity-100"
                    onClick={() => patchTokens((t) => void delete t.colors[name])}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 opacity-40" />
                )}
              </span>
            </div>
          )
        })}
        <div className="flex items-center gap-2 border-t border-line bg-panel-2/20 px-3 py-2">
          <CommitInput
            label="New colour name"
            placeholder="New token, e.g. brand-2 or chart-1"
            value={newName}
            onCommit={setNewName}
            className="flex-1"
          />
          <Button
            size="sm"
            disabled={!/^[a-z][a-z0-9-]{0,31}$/.test(newName) || newName in c}
            onClick={() => {
              setLight(newName, mix(c.primary, c.accent, 0.5))
              setNewName('')
            }}
          >
            <Plus className="h-3 w-3" /> Add token
          </Button>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-panel-2/30 px-3 py-2.5 text-ui-md text-ink-2">
        <Info className="h-4 w-4 shrink-0 text-ink-3" />
        <span className="flex-1">
          {failing.length
            ? `${failing.join(', ')} ${failing.length === 1 ? "doesn't" : "don't"} reach AA contrast for text.`
            : 'All text pairs reach AA contrast.'}
        </span>
        {failing.length > 0 && (
          <Button size="sm" onClick={() => failing.forEach(fix)}>
            <Wand2 className="h-3 w-3" /> Fix all
          </Button>
        )}
      </div>
    </div>
  )
}
