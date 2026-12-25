import { ALL_SECTIONS, SECTION_LABELS } from '@shared/design-system/normalize'
import type { TokenSection } from '@shared/types'
import { Maximize2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/button'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { DesignSystemEditorHost } from './DesignSystemEditor'
import { openEditor } from './editor-store'
import { VariantsBlock } from './VariantsBlock'

/**
 * Right sidebar "Design system" tab: a summary of the tokens, a prompt box
 * that changes the system or makes options (whole system or one section),
 * and the open option groups with previews on real screens. The full editor
 * opens as a window over the canvas.
 */
export function DesignSystemPanel() {
  const ds = useProject((s) => s.project?.designSystem)
  const [section, setSection] = useState<TokenSection | undefined>(undefined)
  if (!ds) return null
  const t = ds.tokens
  const chip = 'truncate rounded bg-panel-2 px-2 py-1 text-left hover:bg-panel-hover'

  return (
    <div className="h-full space-y-4 overflow-y-auto p-3">
      <DesignSystemEditorHost inPanel />
      <section>
        <div className="mb-2 flex items-center justify-between">
          <div className="truncate text-ui-md font-semibold text-ink">{ds.name}</div>
          <Button
            size="sm"
            onClick={() => openEditor(section ?? 'colors')}
            aria-label="Open design system editor"
          >
            <Maximize2 className="h-3 w-3" /> Edit
          </Button>
        </div>
        <button
          onClick={() => openEditor('colors')}
          className="flex w-full overflow-hidden rounded-md border border-line"
          aria-label="Edit colours"
        >
          {(['background', 'surface', 'primary', 'secondary', 'accent', 'foreground'] as const).map(
            (k) => (
              <span
                key={k}
                title={`${k} ${t.colors[k]}`}
                className="h-7 flex-1"
                style={{ background: t.colors[k] }}
              />
            ),
          )}
        </button>
        <div className="mt-2 grid grid-cols-2 gap-1 text-ui text-ink-2">
          <button className={chip} onClick={() => openEditor('typography')}>
            <span className="text-ink-3">Type </span>
            {t.typography.fonts.display.family}
            {t.typography.fonts.display.family !== t.typography.fonts.sans.family &&
              ` / ${t.typography.fonts.sans.family}`}
          </button>
          <button className={chip} onClick={() => openEditor('radius')}>
            <span className="text-ink-3">Radius </span>
            {t.radius.md}
          </button>
          <button className={chip} onClick={() => openEditor('spacing')}>
            <span className="text-ink-3">Spacing </span>
            {t.spacing.unit}px, {t.spacing.density}
          </button>
          <button className={chip} onClick={() => openEditor('presets')}>
            <span className="text-ink-3">Presets, import, export</span>
          </button>
        </div>
      </section>
      <section>
        <div className="mb-2 text-ui font-semibold uppercase tracking-wide text-ink-3">
          Change the system
        </div>
        <div role="radiogroup" aria-label="What to change" className="mb-2 flex flex-wrap gap-1">
          {[undefined, ...ALL_SECTIONS].map((s) => (
            <button
              key={s ?? 'all'}
              role="radio"
              aria-checked={s === section}
              onClick={() => setSection(s)}
              className={cn(
                'rounded-full px-2 py-0.5 text-ui',
                s === section ? 'bg-brand/20 text-ink' : 'bg-panel-2 text-ink-3 hover:text-ink-2',
              )}
            >
              {s ? SECTION_LABELS[s] : 'Everything'}
            </button>
          ))}
        </div>
        <VariantsBlock key={section ?? 'all'} section={section} compact />
      </section>
    </div>
  )
}
