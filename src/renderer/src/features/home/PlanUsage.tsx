import type { PlanLimit } from '@shared/types'
import { cn } from '../../lib/utils'
import { usePlanLimits } from '../../state/plan-limits'

const resetText = (iso?: string) => {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  if (!(ms > 0)) return 'resets soon'
  const h = Math.floor(ms / 3_600_000)
  const m = Math.round((ms % 3_600_000) / 60_000)
  if (h >= 24) return `resets ${new Date(iso).toLocaleDateString(undefined, { weekday: 'short' })}`
  return h > 0 ? `resets in ${h}h ${m}m` : `resets in ${m}m`
}

/**
 * The plan limits Claude Code or Codex reported on their last run: one bar per
 * window (session, weekly) with how much is left and when it resets. Before
 * any run, or with a CLI that doesn't report limits, it says so.
 */
export function PlanUsage({ provider }: { provider: 'claude-code' | 'codex' }) {
  const entry = usePlanLimits((s) => s.byProvider[provider])
  if (!entry)
    return (
      <p data-testid="plan-usage" className="mt-1.5 text-ui text-ink-3">
        Plan usage shows after your next generation.
      </p>
    )
  return (
    <div data-testid="plan-usage" className="mt-2 space-y-2">
      {entry.limits.map((l) => (
        <LimitRow key={l.label} limit={l} />
      ))}
    </div>
  )
}

function LimitRow({ limit }: { limit: PlanLimit }) {
  const used = limit.usedPercent
  const left = used === undefined ? null : Math.max(0, 100 - used)
  const blocked = limit.status === 'rejected'
  const warn = blocked || limit.status === 'allowed_warning' || (used ?? 0) >= 80
  return (
    <div className="text-ui">
      <div className="flex items-center justify-between gap-2 text-ink-2">
        <span>{limit.label}</span>
        <span className={cn(warn ? 'text-amber-400' : 'text-ink-3')}>
          {blocked ? 'limit reached' : left !== null ? `${left}% left` : 'available'}
        </span>
      </div>
      {used !== undefined && (
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-line">
          <div
            className={cn('h-full rounded-full', warn ? 'bg-amber-400' : 'bg-brand')}
            style={{ width: `${used}%` }}
          />
        </div>
      )}
      {limit.resetsAt && <div className="mt-0.5 text-ink-3">{resetText(limit.resetsAt)}</div>}
    </div>
  )
}
