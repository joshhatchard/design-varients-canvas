import type { ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '../../lib/utils'

/** One setting: label and help on the left, the control on the right. */
export function SettingsRow({
  label,
  description,
  children,
  stacked,
  className,
}: {
  label: ReactNode
  description?: ReactNode
  children: ReactNode | ((labelId: string) => ReactNode)
  /** Put the control under the label (wide controls). */
  stacked?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <div
      className={cn(
        'flex gap-6 border-b border-line py-3.5 last:border-b-0',
        stacked ? 'flex-col gap-2.5' : 'items-center justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        <div id={id} className="text-ui-lg font-medium text-ink">
          {label}
        </div>
        {description && <div className="mt-0.5 text-ui-md text-ink-2">{description}</div>}
      </div>
      <div className={cn('shrink-0', stacked && 'w-full')}>
        {typeof children === 'function' ? children(id) : children}
      </div>
    </div>
  )
}

export function SettingsSection({
  title,
  description,
  children,
  actions,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <section className="mb-8">
      <div className="mb-1 flex items-end justify-between gap-4">
        <div>
          <h3 className="text-[16px] leading-6 font-semibold tracking-[-0.01em] text-ink">
            {title}
          </h3>
          {description && <p className="mt-0.5 text-ui-lg text-ink-2">{description}</p>}
        </div>
        {actions}
      </div>
      <div>{children}</div>
    </section>
  )
}
