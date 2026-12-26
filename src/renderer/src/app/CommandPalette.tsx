import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { Screen } from '@shared/types'
import { cn } from '../lib/utils'
import { emit } from '../lib/event-bus'
import { generateElementVariants, generateScreenVariants } from '../state/generation'
import { useProject } from '../state/project-store'
import { useSettings } from '../state/settings-store'
import { useUI } from '../state/ui-store'

interface Command {
  id: string
  label: string
  hint?: string
  group: string
  run: () => void
  when?: () => boolean
}

/** Stable empty list: a new [] from a zustand selector would re-render forever. */
const NO_SCREENS: Screen[] = []

const inProject = () => useUI.getState().route.name === 'project' && !!useProject.getState().project

/** Figma-style quick actions (Cmd/Ctrl+/ or Cmd/Ctrl+P). */
export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const screens = useProject((s) => s.project?.screens ?? NO_SCREENS)

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && (e.key === '/' || e.key.toLowerCase() === 'p')) {
        e.preventDefault()
        setOpen((o) => !o)
        setQuery('')
        setIndex(0)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const commands = useMemo<Command[]>(() => {
    const ui = useUI.getState
    const set = useSettings.getState
    const base: Command[] = [
      {
        id: 'new-screen',
        group: 'Create',
        label: 'New screen…',
        run: () => emit({ type: 'chat/focus-input', prefill: 'Add a ' }),
        when: inProject,
      },
      {
        id: 'variants',
        group: 'Create',
        label: 'Create variants of selection',
        run: () => {
          const el = ui().selectedElement
          if (el) {
            void generateElementVariants(el.screenId, el.elementId, 'Alternatives for this element')
            return
          }
          const screen = useProject
            .getState()
            .project?.screens.find((s) => s.id === ui().selectedScreenIds[0])
          if (screen) void generateScreenVariants(screen.id, `Fresh take on ${screen.name}`)
        },
        when: () => inProject() && (ui().selectedScreenIds.length > 0 || !!ui().selectedElement),
      },
      {
        id: 'ds',
        group: 'Design system',
        label: 'Open design system',
        run: () => ui().openDesignSystem(),
        when: inProject,
      },
      {
        id: 'ds-all',
        group: 'Design system',
        label: 'All design systems',
        run: () => ui().openHomeSection('systems'),
      },
      {
        id: 'fit',
        group: 'View',
        label: 'Zoom to fit',
        hint: '⇧1',
        run: () => emit({ type: 'canvas/zoom-to-fit' }),
        when: inProject,
      },
      {
        id: 'layers',
        group: 'View',
        label: 'Show or hide sidebar',
        hint: '⌘\\',
        run: () => ui().toggleLeftPanel(),
      },
      {
        id: 'chat',
        group: 'View',
        label: 'Focus AI chat',
        hint: '⌘K',
        run: () => emit({ type: 'chat/focus-input' }),
        when: inProject,
      },
      {
        id: 'undo',
        group: 'Edit',
        label: 'Undo',
        hint: '⌘Z',
        run: () => useProject.getState().undo(),
        when: inProject,
      },
      {
        id: 'redo',
        group: 'Edit',
        label: 'Redo',
        hint: '⇧⌘Z',
        run: () => useProject.getState().redo(),
        when: inProject,
      },
      {
        id: 'export',
        group: 'File',
        label: 'Export…',
        run: () => ui().setExportOpen(true),
        when: inProject,
      },
      {
        id: 'home',
        group: 'File',
        label: 'Go to Recents',
        run: () => ui().openHomeSection('recents'),
      },
      {
        id: 'settings',
        group: 'App',
        label: 'Settings',
        hint: '⌘,',
        run: () => ui().openSettings(),
      },
      { id: 'ai', group: 'App', label: 'Choose AI engine', run: () => ui().openSettings('ai') },
      {
        id: 'theme',
        group: 'App',
        label: 'Toggle light / dark',
        run: () =>
          void set().update({ theme: set().settings.theme === 'light' ? 'dark' : 'light' }),
      },
      ...[1, 2, 3, 4, 6].map((n) => ({
        id: `count-${n}`,
        group: 'Generation',
        label: `Generate ${n} variant${n > 1 ? 's' : ''} at a time`,
        run: () => void set().update({ variantCount: n }),
      })),
    ]
    const goTo: Command[] = screens.map((s) => ({
      id: `go-${s.id}`,
      group: 'Go to screen',
      label: s.name,
      run: () => {
        ui().selectScreens([s.id])
        emit({ type: 'canvas/focus-screen', screenId: s.id })
      },
    }))
    return [...base, ...goTo].filter((c) => !c.when || c.when())
    // Recompute when opened so `when` sees current state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, screens])

  const q = query.trim().toLowerCase()
  const results = q
    ? commands.filter((c) => `${c.group} ${c.label}`.toLowerCase().includes(q))
    : commands
  if (!open) return null

  const run = (c?: Command) => {
    if (!c) return
    setOpen(false)
    c.run()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-black/30 pt-[15vh]"
      onPointerDown={() => setOpen(false)}
    >
      <div
        className="h-fit w-[520px] overflow-hidden rounded-xl border border-line bg-panel shadow-2xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search className="h-4 w-4 text-ink-3" />
          <input
            ref={inputRef}
            value={query}
            placeholder="Search actions and screens"
            className="h-10 flex-1 bg-transparent text-ui-lg outline-none placeholder:text-ink-3"
            onChange={(e) => {
              setQuery(e.target.value)
              setIndex(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false)
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(results.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') run(results[index])
            }}
          />
        </div>
        <div className="max-h-80 overflow-y-auto py-1">
          {results.map((c, i) => (
            <button
              key={c.id}
              onMouseEnter={() => setIndex(i)}
              onClick={() => run(c)}
              className={cn(
                'flex w-full items-center gap-3 px-3 py-1.5 text-left text-ui-md',
                i === index ? 'bg-brand text-white' : 'text-ink',
              )}
            >
              <span
                className={cn(
                  'w-24 shrink-0 text-ui',
                  i === index ? 'text-white/70' : 'text-ink-3',
                )}
              >
                {c.group}
              </span>
              <span className="flex-1 truncate">{c.label}</span>
              {c.hint && (
                <span className={cn('text-ui', i === index ? 'text-white/70' : 'text-ink-3')}>
                  {c.hint}
                </span>
              )}
            </button>
          ))}
          {results.length === 0 && (
            <div className="px-3 py-4 text-center text-ink-3">No matches</div>
          )}
        </div>
      </div>
    </div>
  )
}
