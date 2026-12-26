import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

/** Top row of the picker and fine-tune views: a back link, a title and actions. */
export function FlowHeader({
  onBack,
  backLabel,
  title,
  actions,
}: {
  onBack(): void
  backLabel: string
  /** Text, or a control such as the name field. */
  title: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex min-h-9 items-center gap-4">
      <button
        type="button"
        onClick={onBack}
        aria-label={`Back to ${backLabel.toLowerCase()}`}
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-md pr-2 pl-1 text-ui-lg text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
      >
        <ArrowLeft className="h-4 w-4" />
        {backLabel}
      </button>
      <span className="h-4 w-px bg-line" aria-hidden />
      <div className="min-w-0 flex-1 truncate text-ui-lg font-medium text-ink">{title}</div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
