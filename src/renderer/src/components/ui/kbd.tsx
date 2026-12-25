import { cn } from '../../lib/utils'
import { formatShortcut, shortcutKeys, type ShortcutOS } from './shortcut-format'

/** Keyboard shortcut chip. */
export function Kbd({
  binding,
  className,
  os,
}: {
  binding: string
  className?: string
  os?: ShortcutOS
}) {
  const keys = shortcutKeys(binding, os)
  return (
    <kbd
      aria-label={formatShortcut(binding, os)}
      className={cn('inline-flex items-center gap-0.5 font-sans', className)}
    >
      {keys.map((k, i) => (
        <span
          key={i}
          aria-hidden
          className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-line-strong bg-panel-2 px-1 text-ui text-ink-2"
        >
          {k}
        </span>
      ))}
    </kbd>
  )
}
