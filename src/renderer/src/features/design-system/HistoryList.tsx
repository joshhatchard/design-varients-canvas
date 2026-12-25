import { currentVersionId } from '@shared/design-system/history'
import { SECTION_LABELS } from '@shared/design-system/normalize'
import type { DesignSystem, DesignSystemVersion, TokenSection } from '@shared/types'
import { Eye, History, RotateCcw, Save } from 'lucide-react'
import { Badge, Button, EmptyState } from '../../components/ui'
import { restoreVersion, saveVersion, showProposal } from './actions'

const SOURCE: Record<DesignSystemVersion['source'], string> = {
  initial: 'Start',
  preset: 'Preset',
  variant: 'Option',
  prompt: 'Prompt',
  import: 'Import',
  restore: 'Restore',
  manual: 'Saved',
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

/**
 * Every applied version of the system (a version is saved each time a preset,
 * option, prompt change or import is applied). Compare one against today, or
 * roll back to it. With `section`, only versions that changed that section.
 */
export function HistoryList({ ds, section }: { ds: DesignSystem; section?: TokenSection }) {
  const all = ds.history ?? []
  const current = currentVersionId(ds)
  const list = [...all]
    .reverse()
    .filter((v) => !section || v.source === 'initial' || v.sections.includes(section))
  const unsaved = all.length > 0 && current === null

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-ui-md text-ink-2">
          {section
            ? `Versions that changed ${SECTION_LABELS[section].toLowerCase()}.`
            : 'A version is saved each time you apply a change. Roll back any time.'}
        </p>
        <Button size="sm" variant="outline" onClick={() => saveVersion()} disabled={!unsaved && all.length > 0}>
          <Save className="h-3 w-3" /> {unsaved ? 'Save current edits' : 'Save version'}
        </Button>
      </div>
      {list.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No versions yet"
          description="Apply a preset, an option or a prompt change and it shows up here."
        />
      ) : (
        <ol className="overflow-hidden rounded-xl border border-line">
          {list.map((v) => {
            const isCurrent = v.id === current
            return (
              <li key={v.id} className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0">
                <span className="flex w-16 shrink-0 overflow-hidden rounded">
                  {(['background', 'primary', 'accent', 'foreground'] as const).map((k) => (
                    <span key={k} className="h-5 flex-1" style={{ background: v.tokens.colors[k] }} />
                  ))}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-ui-lg text-ink">{v.label}</span>
                    {isCurrent && <Badge tone="accent">Current</Badge>}
                  </div>
                  <div className="truncate text-ui text-ink-3">
                    {SOURCE[v.source]} · {timeAgo(v.createdAt)}
                    {v.sections.length > 0 && ` · ${v.sections.map((s) => SECTION_LABELS[s]).join(', ')}`}
                  </div>
                </div>
                {!isCurrent && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Compare ${v.label} with now`}
                      onClick={() =>
                        showProposal({
                          title: `Roll back to "${v.label}"`,
                          source: `Saved ${timeAgo(v.createdAt)}`,
                          before: structuredClone(ds.tokens),
                          after: structuredClone(v.tokens),
                          meta: { label: `Restored "${v.label}"`, source: 'restore' },
                        })
                      }
                    >
                      <Eye className="h-3 w-3" />
                    </Button>
                    <Button size="sm" onClick={() => restoreVersion(v.id)}>
                      <RotateCcw className="h-3 w-3" /> Restore
                    </Button>
                  </>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
