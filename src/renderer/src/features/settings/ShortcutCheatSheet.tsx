import { useEffect, useMemo } from 'react'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Kbd } from '../../components/ui/kbd'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { useCheatSheet } from './cheat-sheet-store'
import { FIXED_SHORTCUTS, resolveShortcuts, SHORTCUT_GROUPS, SHORTCUTS } from './shortcuts'

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}

/** "?" anywhere (outside text fields) shows every shortcut, with the user's own keys. */
export function ShortcutCheatSheet() {
  const open = useCheatSheet((s) => s.open)
  const setOpen = useCheatSheet((s) => s.setOpen)
  const overrides = useSettings((s) => s.settings.shortcuts)
  const resolved = useMemo(() => resolveShortcuts(overrides), [overrides])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target)) {
        e.preventDefault()
        setOpen(!useCheatSheet.getState().open)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [setOpen])

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="Keyboard shortcuts"
      description="Press ? any time to see this list."
      size="lg"
      footer={
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false)
            useUI.getState().openSettings('shortcuts')
          }}
        >
          Change shortcuts
        </Button>
      }
    >
      <div className="columns-2 gap-8 px-5 py-4">
        {SHORTCUT_GROUPS.map((group) => {
          const rows = SHORTCUTS.filter((s) => s.group === group && resolved[s.id])
          if (rows.length === 0) return null
          return (
            <section key={group} className="mb-5 break-inside-avoid">
              <h3 className="mb-1.5 text-ui font-medium text-ink-3">{group}</h3>
              <ul>
                {rows.map((s) => (
                  <li key={s.id} className="flex h-8 items-center justify-between gap-4">
                    <span className="text-ui-lg text-ink">{s.label}</span>
                    <Kbd binding={resolved[s.id]} />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <section className="mb-5 break-inside-avoid">
          <h3 className="mb-1.5 text-ui font-medium text-ink-3">Help</h3>
          <ul>
            <li className="flex h-8 items-center justify-between gap-4">
              <span className="text-ui-lg text-ink">Show shortcuts</span>
              <Kbd binding="shift+/" />
            </li>
            {FIXED_SHORTCUTS.map((f) => (
              <li key={f.label} className="flex h-8 items-center justify-between gap-4">
                <span className="text-ui-lg text-ink">{f.label}</span>
                <Kbd binding={f.binding} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Dialog>
  )
}
