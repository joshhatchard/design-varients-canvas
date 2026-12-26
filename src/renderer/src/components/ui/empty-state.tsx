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
      data-slot="empty"
      className={cn(
        'flex flex-col items-center justify-center gap-4 px-6 py-20 text-center',
        className,
      )}
    >
      {icon && (
        <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground [&_svg]:size-5">
          {icon}
        </div>
      )}
      <div className="flex flex-col items-center gap-1.5">
        <div className="text-[16px] leading-6 font-semibold tracking-[-0.01em] text-foreground">
          {title}
        </div>
        {description && (
          <div className="max-w-sm text-ui-lg leading-relaxed text-muted-foreground">
            {description}
          </div>
        )}
      </div>
      {actions && <div className="mt-2 flex gap-2">{actions}</div>}
    </div>
  )
}
