import { ALL_SECTIONS, SECTION_LABELS } from '@shared/design-system/normalize'
import type { DesignSystem, TokenSection } from '@shared/types'
import {
  BookOpen,
  Box,
  Download,
  Layers,
  ListChecks,
  Palette,
  Ruler,
  Sparkles,
  Square,
  SunMedium,
  Type,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/ui/button'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { useDsEditor, type EditorTab } from './editor-store'
import { ColorEditor } from './editors/ColorEditor'
import { CommitInput } from './editors/fields'
import { ExportPanel, GuidelinesPanel, ImportPanel, PresetsPanel } from './editors/LibraryPanels'
import { ComponentEditor, RadiusEditor, ShadowEditor, SpacingEditor } from './editors/ShapeEditors'
import { TypographyEditor } from './editors/TypographyEditor'
import { ScreenPreview } from './ScreenPreview'
import { usePreviewScreens } from './usePreviewScreens'
import { VariantsBlock } from './VariantsBlock'

const ICONS: Record<EditorTab, ReactNode> = {
  explore: <Sparkles className="h-4 w-4" />,
  colors: <Palette className="h-4 w-4" />,
  typography: <Type className="h-4 w-4" />,
  spacing: <Ruler className="h-4 w-4" />,
  radius: <Square className="h-4 w-4" />,
  shadows: <SunMedium className="h-4 w-4" />,
  components: <Box className="h-4 w-4" />,
  presets: <Layers className="h-4 w-4" />,
  import: <Upload className="h-4 w-4" />,
  export: <Download className="h-4 w-4" />,
  guidelines: <ListChecks className="h-4 w-4" />,
}

const LIBRARY: { tab: EditorTab; label: string }[] = [
  { tab: 'presets', label: 'Presets' },
  { tab: 'import', label: 'Import' },
  { tab: 'export', label: 'DESIGN.md' },
  { tab: 'guidelines', label: 'Guidelines' },
]

/**
 * Full-window design-system editor: section nav on the left, the editor for
 * the section (with its own prompt + variants) in the middle, and the tokens
 * applied to real screens on the right. Every edit restyles every screen on
 * the canvas live, because screens only use token classes.
 */
export function DesignSystemEditor({ onClose }: { onClose: () => void }) {
  const ds = useProject((s) => s.project?.designSystem)
  const tab = useDsEditor((s) => s.tab)
  const setTab = useDsEditor((s) => s.setTab)
  const requested = useUI((s) => s.designSystem.section)

  useEffect(() => {
    if (requested) setTab(requested)
  }, [requested, setTab])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement)?.closest?.('input,textarea,select'))
        onClose()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  if (!ds) return null
  const isSection = (ALL_SECTIONS as string[]).includes(tab)

  return (
    <div
      role="dialog"
      aria-label="Design system"
      className="fixed inset-0 z-40 flex flex-col bg-app text-ink"
    >
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
        <BookOpen className="h-4 w-4 text-ink-3" />
        <CommitInput
          label="Design system name"
          value={ds.name}
          className="w-64 bg-transparent text-ui-lg font-semibold"
          onCommit={(name) =>
            name.trim() && useProject.getState().updateDesignSystem({ name: name.trim() })
          }
        />
        <span className="text-ui text-ink-3">Changes apply to every screen as you make them.</span>
        <div className="flex-1" />
        <Button variant="ghost" size="icon" aria-label="Close design system" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Design system sections"
          className="w-48 shrink-0 overflow-y-auto border-r border-line bg-panel p-2"
        >
          <NavButton tab="explore" active={tab} onClick={setTab} label="Explore" />
          <div className="mb-1 mt-3 px-2 text-ui font-semibold uppercase tracking-wide text-ink-3">
            Tokens
          </div>
          {ALL_SECTIONS.map((s) => (
            <NavButton key={s} tab={s} active={tab} onClick={setTab} label={SECTION_LABELS[s]} />
          ))}
          <div className="mb-1 mt-3 px-2 text-ui font-semibold uppercase tracking-wide text-ink-3">
            Library
          </div>
          {LIBRARY.map((l) => (
            <NavButton key={l.tab} tab={l.tab} active={tab} onClick={setTab} label={l.label} />
          ))}
        </nav>
        <main className="w-[540px] shrink-0 overflow-y-auto border-r border-line bg-panel p-4">
          {tab === 'explore' ? (
            <>
              <h2 className="mb-1 text-ui-lg font-semibold">Explore the whole system</h2>
              <p className="mb-3 text-ui-md text-ink-2">
                Describe a direction and get options for colour, type, shape and components
                together, previewed on your screens.
              </p>
              <VariantsBlock />
            </>
          ) : isSection ? (
            <>
              <h2 className="mb-2 text-ui-lg font-semibold">
                {SECTION_LABELS[tab as TokenSection]}
              </h2>
              <div className="mb-4 rounded-lg bg-panel-2/40 p-2">
                <VariantsBlock section={tab as TokenSection} />
              </div>
              <SectionEditor section={tab as TokenSection} ds={ds} />
            </>
          ) : tab === 'presets' ? (
            <PresetsPanel />
          ) : tab === 'import' ? (
            <ImportPanel />
          ) : tab === 'export' ? (
            <ExportPanel ds={ds} />
          ) : (
            <GuidelinesPanel ds={ds} />
          )}
        </main>
        <PreviewColumn ds={ds} />
      </div>
    </div>
  )
}

function NavButton({
  tab,
  active,
  onClick,
  label,
}: {
  tab: EditorTab
  active: EditorTab
  onClick: (t: EditorTab) => void
  label: string
}) {
  return (
    <button
      aria-current={tab === active ? 'page' : undefined}
      onClick={() => onClick(tab)}
      className={cn(
        'flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-ui-md',
        tab === active ? 'bg-brand/15 text-ink' : 'text-ink-2 hover:bg-panel-hover',
      )}
    >
      <span className={tab === active ? 'text-brand' : 'text-ink-3'}>{ICONS[tab]}</span>
      {label}
    </button>
  )
}

function SectionEditor({ section, ds }: { section: TokenSection; ds: DesignSystem }) {
  const t = ds.tokens
  switch (section) {
    case 'colors':
      return <ColorEditor tokens={t} />
    case 'typography':
      return <TypographyEditor tokens={t} />
    case 'spacing':
      return <SpacingEditor tokens={t} />
    case 'radius':
      return <RadiusEditor tokens={t} />
    case 'shadows':
      return <ShadowEditor tokens={t} />
    case 'components':
      return <ComponentEditor tokens={t} />
  }
}

/** Real screens with the current tokens, or a draft (preset, import, candidate) before applying. */
function PreviewColumn({ ds }: { ds: DesignSystem }) {
  const screens = usePreviewScreens(2)
  const draft = useDsEditor((s) => s.draft)
  const clear = useDsEditor((s) => s.previewDraft)
  const [picked, setPicked] = useState<string[] | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) =>
      setWidth(Math.max(280, Math.floor(e!.contentRect.width))),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const shownIds = picked ?? screens.slice(0, 2).map((s) => s.id)
  const shown = screens.filter((s) => shownIds.includes(s.id))
  const tokens = draft?.tokens ?? ds.tokens
  const toggle = (id: string) =>
    setPicked((p) => {
      const cur = p ?? shownIds
      return cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
    })

  return (
    <section aria-label="Preview" className="flex min-w-0 flex-1 flex-col bg-canvas">
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-line px-3 py-2">
        <span className="mr-1 text-ui text-ink-3">Preview on</span>
        {screens.map((s) => (
          <button
            key={s.id}
            aria-pressed={shownIds.includes(s.id)}
            onClick={() => toggle(s.id)}
            className={cn(
              'rounded-full px-2 py-0.5 text-ui',
              shownIds.includes(s.id)
                ? 'bg-brand/20 text-ink'
                : 'bg-panel-2 text-ink-3 hover:text-ink-2',
            )}
          >
            {s.name}
          </button>
        ))}
      </div>
      {draft && (
        <div
          role="status"
          className="flex shrink-0 items-center gap-2 border-b border-line bg-brand/10 px-3 py-2 text-ui-md"
        >
          <span className="flex-1 truncate">
            Previewing <strong>{draft.label}</strong>. Your screens haven't changed yet.
          </span>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              draft.apply()
              clear(null)
            }}
          >
            Apply to all screens
          </Button>
          <Button size="sm" variant="ghost" onClick={() => clear(null)}>
            Cancel
          </Button>
        </div>
      )}
      <div ref={ref} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {shown.map((s) => (
          <ScreenPreview
            key={s.id}
            html={s.html}
            tokens={tokens}
            width={s.width}
            height={s.height}
            displayWidth={Math.min(width - 8, 1100)}
            label={s.name}
          />
        ))}
        {shown.length === 0 && (
          <div className="text-ui-md text-ink-3">Pick a screen to preview.</div>
        )}
      </div>
    </section>
  )
}

/**
 * Mounts the editor when the UI store says the design system is open. Safe to
 * render in more than one place (only the first registered host renders), so
 * the panel can host it today and App can host it later.
 */
export function DesignSystemEditorHost() {
  const open = useUI((s) => s.designSystem.open)
  const close = useUI((s) => s.closeDesignSystem)
  const clearDraft = useDsEditor((s) => s.previewDraft)
  const id = useId()
  const owner = useDsEditor((s) => s.hosts[0] === id)
  useEffect(() => useDsEditor.getState().registerHost(id), [id])
  if (!open || !owner || typeof document === 'undefined') return null
  return createPortal(
    <DesignSystemEditor
      onClose={() => {
        clearDraft(null)
        close()
      }}
    />,
    document.body,
  )
}
