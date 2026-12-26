import { useEffect, useRef } from 'react'
import { ChevronLeft, X } from 'lucide-react'
import { IconButton } from '../../components/ui/button'
import { useAppEvent } from '../../lib/event-bus'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { APP_VERSION } from './app-info'
import { AboutSection } from './sections/AboutSection'
import { AISection } from './sections/AISection'
import { AppearanceSection } from './sections/AppearanceSection'
import { CanvasSection } from './sections/CanvasSection'
import { ExportSection } from './sections/ExportSection'
import { GenerationSection } from './sections/GenerationSection'
import { PrivacySection } from './sections/PrivacySection'
import { ShortcutsSection } from './sections/ShortcutsSection'
import { UsageSection } from './sections/UsageSection'
import { ShortcutCheatSheet } from './ShortcutCheatSheet'
import { SETTINGS_TABS, type SettingsTabDef } from './tabs'
import { useAppearance } from './useAppearance'

/**
 * Settings: a full-window view (Figma 5.1 to 5.6: left nav 220px with App and
 * Account groups, content column 720px). Opened through ui-store
 * `openSettings(tab)` or the `settings/open` event. Always mounted by App.tsx,
 * so it also applies the appearance settings and hosts the shortcut cheat sheet.
 */
export function SettingsDialog() {
  const { open, tab } = useUI((s) => s.settings)
  const openSettings = useUI((s) => s.openSettings)
  const close = useUI((s) => s.closeSettings)
  const projectName = useProject((s) => s.project?.name)
  const onProject = useUI((s) => s.route.name === 'project')
  const content = useRef<HTMLDivElement>(null)

  useAppearance()
  useAppEvent('settings/open', (e) => openSettings(e.tab))

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const h = (e: KeyboardEvent) => {
      // The shortcut recorder and menus stop Escape themselves.
      if (e.key === 'Escape' && !e.defaultPrevented) close()
    }
    window.addEventListener('keydown', h)
    return () => {
      window.removeEventListener('keydown', h)
      previous?.focus?.()
    }
  }, [open, close])

  useEffect(() => {
    content.current?.scrollTo?.({ top: 0 })
  }, [tab])

  if (!open) return <ShortcutCheatSheet />
  const current = SETTINGS_TABS.find((t) => t.id === tab) ?? SETTINGS_TABS[0]!
  const back = onProject && projectName ? projectName : 'projects'

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="fixed inset-0 z-40 flex flex-col bg-app text-ink"
      >
        <header className="drag-region flex h-10 shrink-0 items-center justify-between border-b border-line bg-app pr-2 pl-[calc(88px/var(--dv-zoom,1))]">
          <div className="text-ui-lg font-medium">Settings</div>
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
          <nav
            aria-label="Settings sections"
            className="flex w-[220px] shrink-0 flex-col border-r border-line bg-app px-2 py-3"
          >
            <button
              type="button"
              onClick={close}
              className="mb-4 flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-left text-ui-lg text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="truncate">Back to {back}</span>
            </button>
            <NavGroup
              title="App"
              tabs={SETTINGS_TABS.filter((t) => t.group === 'App')}
              current={current.id}
              onPick={openSettings}
            />
            <NavGroup
              title="Account"
              tabs={SETTINGS_TABS.filter((t) => t.group === 'Account')}
              current={current.id}
              onPick={openSettings}
            />
            <div className="mt-auto">
              <NavGroup
                tabs={SETTINGS_TABS.filter((t) => t.group === 'Help')}
                current={current.id}
                onPick={openSettings}
              />
              <div className="mt-3 px-2 text-ui text-ink-3">Variant {APP_VERSION}</div>
            </div>
          </nav>
          <div ref={content} className="min-w-0 flex-1 overflow-auto">
            <div className="mx-auto max-w-[720px] px-8 pt-8 pb-16">
              <h2 className="text-[20px] leading-7 font-semibold tracking-[-0.01em]">
                {current.label}
              </h2>
              <p className="mt-1 mb-6 text-ui-lg text-ink-2">{current.description}</p>
              {current.id === 'ai' && <AISection />}
              {current.id === 'generation' && <GenerationSection />}
              {current.id === 'general' && <AppearanceSection />}
              {current.id === 'canvas' && <CanvasSection />}
              {current.id === 'export' && <ExportSection />}
              {current.id === 'shortcuts' && <ShortcutsSection />}
              {current.id === 'usage' && <UsageSection />}
              {current.id === 'privacy' && <PrivacySection />}
              {current.id === 'about' && <AboutSection />}
            </div>
          </div>
        </div>
      </div>
      <ShortcutCheatSheet />
    </>
  )
}

function NavGroup({
  title,
  tabs,
  current,
  onPick,
}: {
  title?: string
  tabs: SettingsTabDef[]
  current: string
  onPick(id: SettingsTabDef['id']): void
}) {
  return (
    <div className="mb-4">
      {title && <div className="mb-1 px-2 text-ui text-ink-3">{title}</div>}
      {tabs.map((t) => {
        const Icon = t.icon
        const selected = t.id === current
        return (
          <button
            key={t.id}
            type="button"
            aria-current={selected ? 'page' : undefined}
            onClick={() => onPick(t.id)}
            className={cn(
              'flex h-7 w-full items-center gap-2 rounded-[6px] px-2 text-left text-ui-lg transition-colors focus-visible:outline-2 focus-visible:outline-brand',
              selected
                ? 'bg-panel-hover font-medium text-ink'
                : 'text-ink-2 hover:bg-panel-2 hover:text-ink',
            )}
          >
            <Icon className={cn('h-4 w-4', selected ? 'text-ink' : 'text-ink-3')} />
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
