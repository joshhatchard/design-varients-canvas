import { useState } from 'react'
import { useAppEvent } from '../lib/event-bus'
import { cn } from '../lib/utils'

export function Toaster() {
  const [toasts, setToasts] = useState<{ id: number; level: string; message: string }[]>([])
  useAppEvent('toast', (e) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, level: e.level, message: e.message }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000)
  })
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'rounded-lg px-3 py-2 text-ui-md shadow-lg',
            t.level === 'error' ? 'bg-danger text-white' : 'bg-panel-2 text-ink',
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  )
}
