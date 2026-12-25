import { useEffect, useState } from 'react'
import { RotateCcw, Trash2 } from 'lucide-react'
import type { TrashedProjectSummary } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Spinner } from '../../components/ui/spinner'
import { emit } from '../../lib/event-bus'
import { getBridge } from '../../platform'

/**
 * "Recently deleted": projects moved to the trash, newest first. Restore puts
 * a project back on the home grid; Delete forever removes it for good.
 */
export function RecentlyDeletedDialog({
  open,
  onClose,
  onRestored,
}: {
  open: boolean
  onClose: () => void
  /** Called after a restore so the home grid can refresh. */
  onRestored?: () => void
}) {
  const [items, setItems] = useState<TrashedProjectSummary[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const refresh = () =>
    getBridge()
      .projects.listTrash()
      .then(setItems, () => setItems([]))

  useEffect(() => {
    if (open) void refresh()
  }, [open])

  const close = () => {
    setItems(null)
    onClose()
  }

  const restore = async (t: TrashedProjectSummary) => {
    setBusy(t.trashId)
    try {
      const p = await getBridge().projects.restore(t.trashId)
      emit({
        type: 'toast',
        level: p ? 'success' : 'error',
        message: p ? `Restored “${p.name}”.` : `Couldn't restore “${t.name}”.`,
      })
      onRestored?.()
      await refresh()
    } catch (e) {
      emit({ type: 'toast', level: 'error', message: (e as Error).message })
    } finally {
      setBusy(null)
    }
  }

  const deleteForever = async (t: TrashedProjectSummary) => {
    if (!confirm(`Delete “${t.name}” for good? This can't be undone.`)) return
    setBusy(t.trashId)
    try {
      await getBridge().projects.deleteForever(t.trashId)
      await refresh()
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Recently deleted"
      description="Deleted projects stay here until 30 newer ones push them out."
      size="sm"
    >
      <div className="p-2" data-testid="recently-deleted">
        {items === null && (
          <div className="flex justify-center p-6">
            <Spinner label="Loading" />
          </div>
        )}
        {items?.length === 0 && (
          <p className="p-6 text-center text-ui-md text-ink-3">Nothing has been deleted.</p>
        )}
        <ul className="space-y-1">
          {items?.map((t) => (
            <li
              key={t.trashId}
              className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-panel-hover"
            >
              <div className="h-9 w-14 shrink-0 overflow-hidden rounded bg-panel-2">
                {t.thumbnail && (
                  <img src={t.thumbnail} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-ui-md font-medium text-ink">{t.name}</div>
                <div className="text-ui-sm text-ink-3">
                  {t.screenCount} screens · deleted {new Date(t.deletedAt).toLocaleString()}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={!!busy}
                onClick={() => restore(t)}
                aria-label={`Restore ${t.name}`}
              >
                <RotateCcw className="h-3 w-3" /> Restore
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={!!busy}
                onClick={() => deleteForever(t)}
                aria-label={`Delete ${t.name} forever`}
                title="Delete forever"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  )
}
