import { useCallback, useEffect, useState } from 'react'
import { RotateCcw, Trash2 } from 'lucide-react'
import type { TrashedProjectSummary } from '@shared/types'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/dialog'
import { EmptyState } from '../../components/ui/empty-state'
import { Spinner } from '../../components/ui/spinner'
import { emit } from '../../lib/event-bus'
import { getBridge } from '../../platform'
import { formatDeleted } from './project-actions'

type Pending = { kind: 'one'; item: TrashedProjectSummary } | { kind: 'all' } | null

/** Trash page on home (Figma sidebar "Trash"): restore or delete projects for good. */
export function TrashSection({
  onChanged,
  onCount,
}: {
  /** After a restore, so the project grids refresh. */
  onChanged(): void
  onCount(n: number): void
}) {
  const [items, setItems] = useState<TrashedProjectSummary[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>(null)

  const refresh = useCallback(
    () =>
      getBridge()
        .projects.listTrash()
        .then(
          (rows) => {
            setItems(rows)
            onCount(rows.length)
          },
          () => setItems([]),
        ),
    [onCount],
  )
  useEffect(() => {
    void refresh()
  }, [refresh])

  const restore = async (t: TrashedProjectSummary) => {
    setBusy(t.trashId)
    try {
      const p = await getBridge().projects.restore(t.trashId)
      emit({
        type: 'toast',
        level: p ? 'success' : 'error',
        message: p ? `Restored “${p.name}”.` : `Couldn't restore “${t.name}”.`,
      })
      onChanged()
    } catch (e) {
      emit({ type: 'toast', level: 'error', message: (e as Error).message })
    } finally {
      setBusy(null)
      void refresh()
    }
  }

  const confirm = async () => {
    const p = pending
    setPending(null)
    if (!p || !items) return
    const targets = p.kind === 'all' ? items : [p.item]
    setBusy(p.kind === 'all' ? 'all' : p.item.trashId)
    try {
      for (const t of targets) await getBridge().projects.deleteForever(t.trashId)
      emit({
        type: 'toast',
        level: 'info',
        message: p.kind === 'all' ? 'Trash emptied.' : `Deleted “${p.item.name}” for good.`,
      })
    } catch (e) {
      emit({ type: 'toast', level: 'error', message: (e as Error).message })
    } finally {
      setBusy(null)
      void refresh()
    }
  }

  return (
    <>
      <div className="mb-6 flex items-start gap-3">
        <div className="flex-1">
          <h1 className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">Trash</h1>
          <p className="mt-1 text-ui-lg text-ink-2">
            Deleted projects wait here until you restore them or delete them for good.
          </p>
        </div>
        {items && items.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => setPending({ kind: 'all' })}
            disabled={busy !== null}
          >
            <Trash2 className="h-3.5 w-3.5" /> Empty trash
          </Button>
        )}
      </div>

      {items === null ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Trash2 />}
          title="Trash is empty"
          description="Projects you delete show up here."
        />
      ) : (
        <ul
          className="overflow-hidden rounded-xl border border-line bg-panel"
          data-testid="trash-list"
        >
          {items.map((t) => (
            <li
              key={t.trashId}
              className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0"
            >
              <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md border border-line bg-canvas">
                {t.thumbnail && (
                  <img src={t.thumbnail} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-ui-lg font-medium text-ink">{t.name}</div>
                <div className="text-ui text-ink-3">
                  {formatDeleted(t.deletedAt)} · {t.screenCount}{' '}
                  {t.screenCount === 1 ? 'screen' : 'screens'}
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => void restore(t)}
                disabled={busy !== null}
                aria-label={`Restore ${t.name}`}
              >
                {busy === t.trashId ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Restore
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPending({ kind: 'one', item: t })}
                disabled={busy !== null}
                aria-label={`Delete ${t.name} for good`}
              >
                Delete forever
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={
          pending?.kind === 'all'
            ? 'Empty the trash?'
            : `Delete “${pending?.kind === 'one' ? pending.item.name : ''}” for good?`
        }
        description={
          pending?.kind === 'all'
            ? `All ${items?.length ?? 0} projects in the trash are removed for good. This can't be undone.`
            : "The project and its screens are removed for good. This can't be undone."
        }
        confirmLabel={pending?.kind === 'all' ? 'Empty trash' : 'Delete forever'}
        danger
        onCancel={() => setPending(null)}
        onConfirm={() => void confirm()}
      />
    </>
  )
}
