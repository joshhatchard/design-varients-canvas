import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { cn } from '../../lib/utils'

/** Minimal modal. TODO(settings workstream): swap for Radix Dialog if focus trapping is needed. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  className?: string
}) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onPointerDown={onClose}
    >
      <div
        role="dialog"
        aria-label={title}
        className={cn(
          'flex max-h-[85vh] w-[720px] flex-col rounded-xl border border-line bg-panel shadow-2xl',
          className,
        )}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-10 items-center justify-between border-b border-line px-4">
          <div className="text-ui-lg font-semibold">{title}</div>
          <button onClick={onClose} className="text-ink-3 hover:text-ink" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </div>
    </div>
  )
}
