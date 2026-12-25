import { Wand2 } from 'lucide-react'
import { useState } from 'react'
import type { TokenSection } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { useProject } from '../../state/project-store'
import { generateDesignSystemVariants, pickDesignSystemCandidate } from '../../state/generation'

const SECTIONS: TokenSection[] = ['colors', 'typography', 'radius', 'spacing', 'shadows']

/**
 * Design system panel (right sidebar "Design" tab): tokens, plus variants of the
 * whole system or one section. Token edits restyle every screen live.
 * TODO(design-system workstream): proper editors (colour pickers, font picker
 * with Google Fonts search, type scale preview, radius/shadow previews),
 * candidate previews on real screens, presets, import from URL, DESIGN.md export.
 */
export function DesignSystemPanel() {
  const ds = useProject((s) => s.project?.designSystem)
  const setTokens = useProject((s) => s.setTokens)
  const [prompt, setPrompt] = useState('')
  if (!ds) return null
  const open = ds.variantGroups.filter((g) => g.status === 'open' || g.status === 'generating')

  return (
    <div className="h-full space-y-4 overflow-y-auto p-3">
      <section>
        <div className="mb-2 text-ui font-semibold uppercase tracking-wide text-ink-3">Colours</div>
        <div className="grid grid-cols-2 gap-1.5">
          {Object.entries(ds.tokens.colors).map(([name, value]) => (
            <label key={name} className="flex items-center gap-2 text-ui text-ink-2">
              <input
                type="color"
                value={value.startsWith('#') ? value.slice(0, 7) : '#000000'}
                onChange={(e) =>
                  setTokens({
                    ...ds.tokens,
                    colors: { ...ds.tokens.colors, [name]: e.target.value },
                  })
                }
                className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="truncate">{name}</span>
            </label>
          ))}
        </div>
      </section>
      <section>
        <div className="mb-2 text-ui font-semibold uppercase tracking-wide text-ink-3">
          Explore the system
        </div>
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g. warmer, more premium"
        />
        <div className="mt-2 flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="primary"
            onClick={() => void generateDesignSystemVariants(prompt)}
          >
            <Wand2 className="h-3 w-3" /> Whole system
          </Button>
          {SECTIONS.map((s) => (
            <Button key={s} size="sm" onClick={() => void generateDesignSystemVariants(prompt, s)}>
              {s}
            </Button>
          ))}
        </div>
      </section>
      {open.map((g) => (
        <section key={g.id} className="rounded-lg border border-line p-2">
          <div className="mb-2 text-ui text-ink-2">
            {g.scope.kind === 'all' ? 'System' : g.scope.section} options{' '}
            {g.status === 'generating' && '…'}
          </div>
          <div className="space-y-1.5">
            {g.candidates.map((c) => (
              <button
                key={c.id}
                onClick={() => pickDesignSystemCandidate(g.id, c.id)}
                className="flex w-full items-center gap-2 rounded bg-panel-2 p-2 text-left hover:bg-panel-hover"
              >
                <div className="flex">
                  {(['primary', 'accent', 'background', 'foreground'] as const).map((k) => (
                    <span
                      key={k}
                      className="h-4 w-4 first:rounded-l last:rounded-r"
                      style={{ background: c.tokens.colors[k] }}
                    />
                  ))}
                </div>
                <div className="flex-1 truncate text-ui-md">{c.label}</div>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
