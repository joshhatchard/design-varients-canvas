import { cn } from '../../lib/utils'
import { formatShortcut, shortcutKeys, type ShortcutOS } from './shortcut-format'

/** Keyboard shortcut chip (shadcn/ui kbd). */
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
      data-slot="kbd"
      aria-label={formatShortcut(binding, os)}
      className={cn('inline-flex items-center gap-1 font-sans', className)}
    >
      {keys.map((k, i) => (
        <span
          key={i}
          aria-hidden
          className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border bg-muted px-1.5 text-ui text-muted-foreground"
        >
          {k}
        </span>
      ))}
    </kbd>
  )
}
