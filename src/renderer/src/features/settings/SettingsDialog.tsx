import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { IconButton } from '../../components/ui/button'
import { useAppEvent } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { useUI } from '../../state/ui-store'
import { AboutSection } from './sections/AboutSection'
import { AISection } from './sections/AISection'
import { CanvasSection } from './sections/CanvasSection'
import { ExportSection } from './sections/ExportSection'
import { GeneralSection } from './sections/GeneralSection'
import { GenerationSection } from './sections/GenerationSection'
import { ShortcutsSection } from './sections/ShortcutsSection'
import { SETTINGS_TABS } from './tabs'

/**
 * Settings: a full-window view (UI spec: left nav 220px, content up to 720px).
 * Opened through ui-store `openSettings(tab)` or the `settings/open` event.
 * Kept under its old name so App.tsx needs no change.
 */
export function SettingsDialog() {
  const { open, tab } = useUI((s) => s.settings)
  const openSettings = useUI((s) => s.openSettings)
  const close = useUI((s) => s.closeSettings)
  const content = useRef<HTMLDivElement>(null)

  useAppEvent('settings/open', (e) => openSettings(e.tab))

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const h = (e: KeyboardEvent) => {
      // Shortcut recorder and menus stop Escape themselves.
      if (e.key === 'Escape' && !e.defaultPrevented) close()
    }
    window.addEventListener('keydown', h)
    return () => {
      window.removeEventListener('keydown', h)
      previous?.focus?.()
    }
  }, [open, close])

  useEffect(() => {
    content.current?.scrollTo({ top: 0 })
  }, [tab])

  if (!open) return null
  const current = SETTINGS_TABS.find((t) => t.id === tab) ?? SETTINGS_TABS[0]!

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-40 flex flex-col bg-app text-ink"
    >
      <header className="drag-region flex h-10 shrink-0 items-center justify-between border-b border-line bg-panel pr-2 pl-20">
        <div className="text-ui-lg font-semibold">Settings</div>
        <IconButton
          label="Close settings"
          shortcut="escape"
          className="no-drag"
          onClick={close}
          autoFocus
        >
          <X className="h-4 w-4" />
        </IconButton>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Settings sections" className="w-[220px] shrink-0 border-r border-line p-2">
          {SETTINGS_TABS.map((t) => {
            const Icon = t.icon
            const selected = t.id === current.id
            return (
              <button
                key={t.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => openSettings(t.id)}
                className={cn(
                  'flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-ui-lg transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                  selected
                    ? 'bg-panel-2 font-medium text-ink'
                    : 'text-ink-2 hover:bg-panel-2/60 hover:text-ink',
                )}
              >
                <Icon className={cn('h-4 w-4', selected ? 'text-ink' : 'text-ink-3')} />
                {t.label}
              </button>
            )
          })}
        </nav>
        <div ref={content} className="min-w-0 flex-1 overflow-auto">
          <div className="mx-auto max-w-[720px] px-8 pt-8 pb-16">
            <h2 className="mb-6 text-[20px] leading-7 font-semibold tracking-[-0.01em]">
              {current.label}
            </h2>
            {current.id === 'general' && <GeneralSection />}
            {current.id === 'ai' && <AISection />}
            {current.id === 'generation' && <GenerationSection />}
            {current.id === 'canvas' && <CanvasSection />}
            {current.id === 'shortcuts' && <ShortcutsSection />}
            {current.id === 'export' && <ExportSection />}
            {current.id === 'about' && <AboutSection />}
          </div>
        </div>
      </div>
    </div>
  )
}
