import { AlertCircle, Check, Loader2 } from 'lucide-react'
import { useSaveStatus } from '../platform/autosave'
import { cn } from '../lib/utils'

/** "Saving… / Saved / Couldn't save" next to the project name in the title bar. */
export function SaveIndicator() {
  const state = useSaveStatus((s) => s.state)
  const error = useSaveStatus((s) => s.error)
  if (state === 'idle') return null
  const saving = state === 'pending' || state === 'saving'
  return (
    <span
      data-testid="save-indicator"
      role="status"
      title={state === 'error' ? error : undefined}
      className={cn(
        'no-drag flex items-center gap-1 text-ui',
        state === 'error' ? 'text-danger' : 'text-ink-3',
      )}
    >
      {saving && <Loader2 className="h-3 w-3 animate-spin" />}
      {state === 'saved' && <Check className="h-3 w-3" />}
      {state === 'error' && <AlertCircle className="h-3 w-3" />}
      {saving ? 'Saving…' : state === 'saved' ? 'Saved' : 'Couldn’t save'}
    </span>
  )
}
