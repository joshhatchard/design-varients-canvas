import type { ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '../../lib/utils'

/** One setting row inside a card: label and help on the left, control on the right. */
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
        'flex gap-6 border-b border-line px-4 py-3 last:border-b-0',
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

/**
 * A labelled group of rows. The rows sit in one card (Figma: surface 1,
 * default border, radius 12, 1px dividers). `plain` drops the card for
 * content that draws its own (engine cards, theme pickers).
 */
export function SettingsSection({
  title,
  description,
  children,
  actions,
  plain,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
  actions?: ReactNode
  plain?: boolean
}) {
  return (
    <section className="mb-7">
      <div className="mb-2 flex min-h-6 items-end justify-between gap-4">
        <div>
          <h3 className="dv-eyebrow text-ui-lg font-medium text-ink-2">{title}</h3>
          {description && <p className="mt-0.5 text-ui-md text-ink-3">{description}</p>}
        </div>
        {actions}
      </div>
      {plain ? (
        children
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">{children}</div>
      )}
    </section>
  )
}

/** A quiet note under the sections (Figma: lock icon, surface 2 strip). */
export function SettingsNote({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-xl bg-panel-2 px-4 py-3 text-ui-md text-ink-2 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0">
      {icon}
      {children}
    </p>
  )
}
