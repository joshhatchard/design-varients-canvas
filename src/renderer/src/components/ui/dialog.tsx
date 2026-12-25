import { X } from 'lucide-react'
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../../lib/utils'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const SIZES = {
  sm: 'w-[420px]',
  md: 'w-[720px]',
  lg: 'w-[960px]',
} as const

/**
 * Modal dialog: focus moves in on open and back on close, Tab stays inside,
 * Escape and a backdrop click close it.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  footer,
  size = 'md',
  hideHeader,
  initialFocus,
  children,
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  /** Right-aligned action row pinned to the bottom. */
  footer?: ReactNode
  size?: keyof typeof SIZES
  /** Keep the title for screen readers but don't draw the header bar. */
  hideHeader?: boolean
  /** CSS selector of the element to focus first (defaults to the first focusable). */
  initialFocus?: string
  children: ReactNode
  className?: string
}) {
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const el = panel.current
    const first =
      (initialFocus && el?.querySelector<HTMLElement>(initialFocus)) ||
      el?.querySelector<HTMLElement>('[data-autofocus]') ||
      el?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? el)?.focus()
    const h = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onCloseRef.current()
    }
    window.addEventListener('keydown', h)
    return () => {
      window.removeEventListener('keydown', h)
      previous?.focus?.()
    }
  }, [open, initialFocus])

  const trapTab = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !panel.current) return
    const els = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE))
    if (els.length === 0) return
    const first = els[0]!
    const last = els[els.length - 1]!
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onPointerDown={onClose}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onKeyDown={trapTab}
        className={cn(
          'flex max-h-[85vh] max-w-[calc(100vw-32px)] flex-col rounded-2xl border border-line bg-panel shadow-2xl outline-none',
          SIZES[size],
          className,
        )}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {hideHeader ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : (
          <div className="flex min-h-11 items-start justify-between gap-4 border-b border-line px-4 py-3">
            <div>
              <h2 id={titleId} className="text-[16px] leading-6 font-semibold tracking-[-0.01em]">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-0.5 text-ui-lg text-ink-2">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-0.5 rounded-[6px] p-1 text-ink-3 hover:bg-panel-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/** Small confirm dialog (replaces window.confirm, which Electron styles badly). */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description?: ReactNode
  confirmLabel?: string
  danger?: boolean
  onConfirm(): void
  onCancel(): void
}) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className="h-8 rounded-[6px] bg-panel-2 px-3 text-ui-md font-medium text-ink hover:bg-panel-hover"
          >
            Cancel
          </button>
          <button
            type="button"
            data-autofocus
            onClick={onConfirm}
            className={cn(
              'h-8 rounded-[6px] px-3 text-ui-md font-medium text-white',
              danger ? 'bg-danger hover:bg-danger/90' : 'bg-brand hover:bg-brand/90',
            )}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      {description && <div className="px-4 py-3 text-ui-lg text-ink-2">{description}</div>}
    </Dialog>
  )
}
