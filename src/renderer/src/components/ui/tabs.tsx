import type { KeyboardEvent, ReactNode } from 'react'
import { useId, useRef } from 'react'
import { cn } from '../../lib/utils'

export interface TabItem<T extends string> {
  value: T
  label: ReactNode
  /** Small count or dot shown after the label. */
  badge?: ReactNode
}

export interface TabsProps<T extends string> {
  value: T
  items: readonly TabItem<NoInfer<T>>[]
  onValueChange(value: NoInfer<T>): void
  'aria-label': string
  className?: string
  /** Render the panel for the selected tab. Omit to render panels yourself. */
  children?: (value: T) => ReactNode
}

/** Underline tabs (panel headers). Arrow keys, Home and End move between tabs. */
export function Tabs<T extends string>({
  value,
  items,
  onValueChange,
  className,
  children,
  ...aria
}: TabsProps<T>) {
  const id = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (e: KeyboardEvent) => {
    const i = items.findIndex((t) => t.value === value)
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % items.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    if (next < 0) return
    e.preventDefault()
    onValueChange(items[next]!.value)
    refs.current[next]?.focus()
  }

  return (
    <>
      <div
        role="tablist"
        aria-label={aria['aria-label']}
        onKeyDown={onKeyDown}
        className={cn('flex h-9 items-stretch gap-3 border-b border-line px-3', className)}
      >
        {items.map((t, i) => {
          const selected = t.value === value
          return (
            <button
              key={t.value}
              ref={(el) => void (refs.current[i] = el)}
              id={`${id}-tab-${t.value}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={children ? `${id}-panel` : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => onValueChange(t.value)}
              className={cn(
                '-mb-px inline-flex items-center gap-1.5 border-b-2 text-ui-md font-medium transition-colors focus-visible:outline-none focus-visible:text-ink',
                selected ? 'border-brand text-ink' : 'border-transparent text-ink-2 hover:text-ink',
              )}
            >
              {t.label}
              {t.badge != null && <span className="text-ui text-ink-3">{t.badge}</span>}
            </button>
          )
        })}
      </div>
      {children && (
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`}>
          {children(value)}
        </div>
      )}
    </>
  )
}
