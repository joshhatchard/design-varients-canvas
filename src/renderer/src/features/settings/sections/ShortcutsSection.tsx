import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Keyboard, RotateCcw, Search } from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { Kbd } from '../../../components/ui/kbd'
import { cn } from '../../../lib/utils'
import { useSettings } from '../../../state/settings-store'
import {
  bindingFromEvent,
  FIXED_SHORTCUTS,
  findConflicts,
  resolveShortcuts,
  SHORTCUT_GROUPS,
  SHORTCUTS,
  withShortcut,
  type ShortcutId,
} from '../shortcuts'
import { openShortcutCheatSheet } from '../cheat-sheet-store'
import { SettingsSection } from '../SettingsRow'

export function ShortcutsSection() {
  const overrides = useSettings((s) => s.settings.shortcuts)
  const update = useSettings((s) => s.update)
  const [query, setQuery] = useState('')
  const [recording, setRecording] = useState<ShortcutId | null>(null)

  const resolved = useMemo(() => resolveShortcuts(overrides), [overrides])
  const conflicts = useMemo(() => findConflicts(resolved), [resolved])
  const hasOverrides = Object.keys(overrides ?? {}).length > 0

  const save = (id: ShortcutId, binding: string | null) =>
    void update((s) => ({ ...s, shortcuts: withShortcut(s.shortcuts, id, binding) }))

  useEffect(() => {
    if (!recording) return
    const h = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setRecording(null)
        return
      }
      const b = bindingFromEvent(e)
      if (!b) return
      save(recording, b)
      setRecording(null)
    }
    // Capture phase so the app's own shortcuts don't fire while recording.
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording])

  const q = query.trim().toLowerCase()
  const visible = SHORTCUTS.filter(
    (s) => !q || s.label.toLowerCase().includes(q) || s.group.toLowerCase().includes(q),
  )

  return (
    <SettingsSection
      title="Keyboard shortcuts"
      plain
      actions={
        hasOverrides && (
          <Button variant="ghost" size="sm" onClick={() => void update({ shortcuts: {} })}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset all
          </Button>
        )
      }
    >
      <div className="mb-2 flex items-center gap-2">
        <Input
          aria-label="Search shortcuts"
          placeholder="Search shortcuts"
          leading={<Search />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button onClick={openShortcutCheatSheet} className="shrink-0">
          <Keyboard className="h-3.5 w-3.5" /> Cheat sheet
        </Button>
      </div>
      {SHORTCUT_GROUPS.map((group) => {
        const rows = visible.filter((s) => s.group === group)
        if (rows.length === 0) return null
        return (
          <div key={group} className="mt-4">
            <div className="mb-1 text-ui font-medium text-ink-3">{group}</div>
            <ul className="rounded-xl border border-line bg-panel">
              {rows.map((s) => {
                const binding = resolved[s.id]
                const clash = binding ? conflicts.get(binding) : undefined
                const custom = overrides?.[s.id] !== undefined
                const isRecording = recording === s.id
                return (
                  <li
                    key={s.id}
                    className="flex h-10 items-center gap-3 border-b border-line px-3 last:border-b-0"
                  >
                    <span className="flex-1 text-ui-lg text-ink">{s.label}</span>
                    {clash && (
                      <span
                        className="flex items-center gap-1 text-ui text-amber-700 dark:text-amber-300"
                        title={`Also used by ${clash
                          .filter((id) => id !== s.id)
                          .map((id) => SHORTCUTS.find((x) => x.id === id)?.label)
                          .join(', ')}`}
                      >
                        <AlertTriangle className="h-3 w-3" /> Clash
                      </span>
                    )}
                    {custom && !isRecording && (
                      <button
                        type="button"
                        onClick={() => save(s.id, null)}
                        className="text-ui text-ink-3 hover:text-ink"
                        aria-label={`Reset ${s.label}`}
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Change shortcut for ${s.label}`}
                      onClick={() => setRecording(isRecording ? null : s.id)}
                      className={cn(
                        'flex h-7 min-w-24 items-center justify-end rounded-[6px] px-1.5 transition-colors hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-brand',
                        isRecording && 'bg-brand/15 ring-1 ring-brand',
                      )}
                    >
                      {isRecording ? (
                        <span className="text-ui-md text-brand">Press keys…</span>
                      ) : binding ? (
                        <Kbd binding={binding} />
                      ) : (
                        <span className="text-ui-md text-ink-3">None</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      {!q && (
        <div className="mt-4">
          <div className="mb-1 text-ui font-medium text-ink-3">Fixed</div>
          <ul className="rounded-xl border border-line bg-panel">
            {FIXED_SHORTCUTS.map((f) => (
              <li
                key={f.label}
                className="flex h-10 items-center gap-3 border-b border-line px-3 last:border-b-0"
              >
                <span className="flex-1 text-ui-lg text-ink-2">{f.label}</span>
                <span className="px-1.5">
                  <Kbd binding={f.binding} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {visible.length === 0 && (
        <p className="mt-6 text-center text-ui-lg text-ink-3">No shortcuts match “{query}”.</p>
      )}
    </SettingsSection>
  )
}
