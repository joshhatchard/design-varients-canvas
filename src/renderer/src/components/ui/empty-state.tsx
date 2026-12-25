import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

/** Centred icon + title + text + actions, for empty lists and first runs. */
export function EmptyState({
  icon,
  title,
  description,
  actions,
  className,
}: {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn('flex flex-col items-center justify-center gap-3 py-16 text-center', className)}
    >
      {icon && (
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-panel-2 text-ink-2 [&_svg]:h-5 [&_svg]:w-5">
          {icon}
        </div>
      )}
      <div className="text-[16px] leading-6 font-semibold tracking-[-0.01em] text-ink">{title}</div>
      {description && <div className="max-w-sm text-ui-lg text-ink-2">{description}</div>}
      {actions && <div className="mt-2 flex gap-2">{actions}</div>}
    </div>
  )
}
