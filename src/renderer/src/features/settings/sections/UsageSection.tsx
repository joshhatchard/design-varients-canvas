import { useCallback, useEffect, useState } from 'react'
import { BarChart3, CheckCircle2, Info, RefreshCw, XCircle } from 'lucide-react'
import type { UsageSummary, UsageTotals } from '@shared/ai/usage'
import type { AIPurpose, ProviderId } from '@shared/types'
import { Button } from '../../../components/ui/button'
import { ConfirmDialog } from '../../../components/ui/dialog'
import { EmptyState } from '../../../components/ui/empty-state'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Spinner } from '../../../components/ui/spinner'
import { emit } from '../../../lib/event-bus'
import { cn } from '../../../lib/utils'
import { getBridge } from '../../../platform'
import { formatEdited } from '../../home/project-actions'
import { ENGINE_INFO } from '../options'
import { formatDuration } from '../provider-test'
import { SettingsNote, SettingsSection } from '../SettingsRow'
import { compactNumber, formatCost, formatTotalTime, PURPOSE_LABELS } from '../usage-format'

type Range = 'last24h' | 'last7d' | 'total'
const RANGES: { value: Range; label: string }[] = [
  { value: 'last24h', label: 'Last day' },
  { value: 'last7d', label: 'Last week' },
  { value: 'total', label: 'All time' },
]

/** Settings > Usage: totals from the local run log (AI engine PR #41). */
export function UsageSection() {
  const bridge = getBridge()
  const supported = !!bridge.ai.usage
  const [summary, setSummary] = useState<UsageSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [range, setRange] = useState<Range>('last7d')
  const [confirmClear, setConfirmClear] = useState(false)

  const load = useCallback(() => {
    if (!bridge.ai.usage) return
    void bridge.ai.usage().then(
      (s) => {
        setSummary(s)
        setError(null)
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    )
  }, [bridge])
  useEffect(load, [load])

  if (!supported)
    return (
      <EmptyState
        icon={<BarChart3 />}
        title="Usage isn't available here yet"
        description="This build doesn't record AI runs. Update the app to see your usage."
      />
    )
  if (error)
    return (
      <EmptyState
        icon={<XCircle />}
        title="Couldn't read usage"
        description={error}
        actions={<Button onClick={load}>Try again</Button>}
      />
    )
  if (!summary)
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading usage" />
      </div>
    )

  const t = summary[range]
  const byProvider = Object.entries(summary.byProvider) as [ProviderId, UsageTotals][]
  const byPurpose = (Object.entries(summary.byPurpose) as [AIPurpose, UsageTotals][]).sort(
    (a, b) => b[1].runs - a[1].runs,
  )
  const maxPurpose = Math.max(1, ...byPurpose.map(([, v]) => v.runs))
  const tokens = t.inputTokens + t.outputTokens

  return (
    <>
      <SettingsSection
        title="Totals"
        plain
        actions={
          <div className="flex items-center gap-2">
            <SegmentedControl<Range>
              aria-label="Time range"
              size="sm"
              value={range}
              onValueChange={setRange}
              options={RANGES}
            />
            <Button variant="ghost" size="sm" onClick={load} aria-label="Refresh usage">
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        }
      >
        <div data-testid="usage-totals" className="grid grid-cols-4 gap-3">
          <Stat
            label="Generations"
            value={compactNumber(t.runs)}
            sub={t.failed ? `${t.failed} failed` : 'none failed'}
          />
          <Stat
            label="AI time"
            value={formatTotalTime(t.durationMs)}
            sub={t.runs ? `${formatDuration(Math.round(t.durationMs / t.runs))} each` : '–'}
          />
          <Stat
            label="Tokens"
            value={compactNumber(tokens)}
            sub={
              tokens
                ? `${compactNumber(t.inputTokens)} in · ${compactNumber(t.outputTokens)} out`
                : 'Not reported'
            }
          />
          <Stat label="Cost" value={formatCost(t.costUsd)} sub="API key runs only" />
        </div>
      </SettingsSection>

      {summary.total.runs === 0 ? (
        <EmptyState
          icon={<BarChart3 />}
          title="No AI runs yet"
          description="Generate a screen and your usage shows up here."
        />
      ) : (
        <>
          <SettingsSection title="By engine">
            <table className="w-full text-ui-md">
              <thead>
                <tr className="text-left text-ui text-ink-3">
                  <th className="px-4 py-2 font-normal">Engine</th>
                  <th className="px-4 py-2 text-right font-normal">Runs</th>
                  <th className="px-4 py-2 text-right font-normal">Time</th>
                  <th className="px-4 py-2 text-right font-normal">Tokens</th>
                  <th className="px-4 py-2 text-right font-normal">Cost</th>
                </tr>
              </thead>
              <tbody>
                {byProvider.map(([id, v]) => (
                  <tr key={id} className="border-t border-line">
                    <td className="px-4 py-2.5 text-ink">{ENGINE_INFO[id]?.name ?? id}</td>
                    <td className="px-4 py-2.5 text-right text-ink-2 tabular-nums">{v.runs}</td>
                    <td className="px-4 py-2.5 text-right text-ink-2 tabular-nums">
                      {formatTotalTime(v.durationMs)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-ink-2 tabular-nums">
                      {compactNumber(v.inputTokens + v.outputTokens)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-ink-2 tabular-nums">
                      {formatCost(v.costUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SettingsSection>

          <SettingsSection title="What it was for">
            <ul className="space-y-2 px-4 py-3">
              {byPurpose.map(([p, v]) => (
                <li
                  key={p}
                  className="grid grid-cols-[160px_minmax(0,1fr)_48px] items-center gap-3 text-ui-md"
                >
                  <span className="truncate text-ink">{PURPOSE_LABELS[p] ?? p}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-panel-2">
                    <span
                      className="block h-full rounded-full bg-brand"
                      style={{ width: `${(v.runs / maxPurpose) * 100}%` }}
                    />
                  </span>
                  <span className="text-right text-ink-2 tabular-nums">{v.runs}</span>
                </li>
              ))}
            </ul>
          </SettingsSection>

          <SettingsSection
            title="Recent runs"
            actions={
              bridge.ai.clearUsage && (
                <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
                  Clear history
                </Button>
              )
            }
          >
            <ul data-testid="usage-recent">
              {summary.recent.slice(0, 12).map((r) => (
                <li
                  key={r.runId + r.at}
                  className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-ui-md last:border-b-0"
                >
                  {r.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ok" aria-label="Succeeded" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-danger" aria-label="Failed" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {PURPOSE_LABELS[r.purpose] ?? r.purpose}
                    {!r.ok && r.errorKind && (
                      <span className="text-ink-3"> · {r.errorKind.replace(/-/g, ' ')}</span>
                    )}
                  </span>
                  <span className="text-ink-2">
                    {ENGINE_INFO[r.provider]?.name ?? r.provider}
                    {r.requestedProvider && (
                      <span className="text-ink-3">
                        {' '}
                        (fallback from{' '}
                        {ENGINE_INFO[r.requestedProvider]?.name ?? r.requestedProvider})
                      </span>
                    )}
                  </span>
                  <span className={cn('w-16 text-right text-ink-2 tabular-nums')}>
                    {formatDuration(r.durationMs)}
                  </span>
                  <span className="w-28 text-right text-ui text-ink-3">
                    {formatEdited(r.at).replace(/^Edited /, '')}
                  </span>
                </li>
              ))}
            </ul>
          </SettingsSection>
        </>
      )}

      <SettingsNote icon={<Info />}>
        Claude Code and Codex on a subscription have no per-run price, so their cost shows as $0.
        Time and tokens are what count against your plan.
      </SettingsNote>

      <ConfirmDialog
        open={confirmClear}
        title="Clear usage history?"
        description="Every recorded run is removed from this computer. Your projects aren't touched."
        confirmLabel="Clear history"
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false)
          void bridge.ai.clearUsage?.().then(() => {
            emit({ type: 'toast', level: 'success', message: 'Usage history cleared.' })
            load()
          })
        }}
      />
    </>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-4 py-3">
      <div className="text-ui text-ink-3">{label}</div>
      <div className="mt-1 text-[20px] leading-7 font-semibold text-ink tabular-nums">{value}</div>
      <div className="mt-0.5 truncate text-ui text-ink-3">{sub}</div>
    </div>
  )
}
