import { typeScale } from '@shared/design-system/css'
import { ALL_SECTIONS } from '@shared/design-system/normalize'
import { PRESETS } from '@shared/design-system/presets'
import type { DesignSystem, TokenSection } from '@shared/types'
import {
  BookOpen,
  Box,
  Download,
  FileText,
  History,
  LayoutGrid,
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
import { useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button, SegmentedControl, Tabs } from '../../components/ui'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { patchTokens } from './actions'
import { useDsEditor, type EditorTab, type SectionTab } from './editor-store'
import { ColorEditor } from './editors/ColorEditor'
import { CommitInput } from './editors/fields'
import { ExportPanel, GuidelinesPanel, ImportPanel, PresetsPanel } from './editors/LibraryPanels'
import { ComponentEditor, RadiusEditor, ShadowEditor, SpacingEditor } from './editors/ShapeEditors'
import { TypographyEditor } from './editors/TypographyEditor'
import { editorRightInset, timeAgo } from './format'
import { HistoryList } from './HistoryList'
import { ProposedChange } from './ProposedChange'
import { SaveToLibraryButton } from './SaveToLibraryButton'
import { ScreenPreview } from './ScreenPreview'
import { usePreviewScreen, usePreviewScreens, useTokenUsage } from './usePreviewScreens'
import { VariantsBlock } from './VariantsBlock'

const ICONS: Record<EditorTab, ReactNode> = {
  overview: <LayoutGrid className="h-4 w-4" />,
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
  history: <History className="h-4 w-4" />,
}

const SECTION_NAV: Record<TokenSection, string> = {
  colors: 'Colour',
  typography: 'Typography',
  spacing: 'Spacing',
  radius: 'Radius',
  shadows: 'Shadows',
  components: 'Components',
}

function counts(ds: DesignSystem): Record<EditorTab, number | undefined> {
  const t = ds.tokens
  return {
    overview: undefined,
    colors: Object.keys(t.colors).length,
    typography: Object.keys(typeScale(t.typography.baseSize, t.typography.scaleRatio)).length,
    spacing: 9,
    radius: Object.keys(t.radius).length,
    shadows: Object.keys(t.shadows).length,
    components: t.components ? Object.keys(t.components).length : 0,
    presets: PRESETS.length,
    import: undefined,
    export: undefined,
    guidelines: ds.guidelines.length || undefined,
    history: ds.history?.length || undefined,
  }
}

/**
 * The design-system page (Figma frames 2.1 to 2.6): section nav and the
 * pages using the system on the left; each section has Tokens, Variants and
 * History tabs. Proposed changes (prompt edits, presets, imports, compared
 * options, roll-backs) open as a before/after review with a token diff.
 * Every applied change restyles every screen and is saved as a version.
 */
export function DesignSystemEditor({ onClose }: { onClose: () => void }) {
  const ds = useProject((s) => s.project?.designSystem)
  const tab = useDsEditor((s) => s.tab)
  const setTab = useDsEditor((s) => s.setTab)
  const proposal = useDsEditor((s) => s.proposal)
  const requested = useUI((s) => s.designSystem.section)

  useEffect(() => {
    if (requested) setTab(requested)
  }, [requested, setTab])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement)?.closest?.('input,textarea,select'))
        return
      if (useDsEditor.getState().proposal) useDsEditor.getState().setProposal(null)
      else onClose()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  if (!ds) return null
  const isSection = (ALL_SECTIONS as string[]).includes(tab)

  return (
    <div className="flex h-full bg-app text-ink">
      <Sidebar ds={ds} onClose={onClose} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-[860px] flex-col px-8 py-6">
          {proposal ? (
            <ProposedChange key={proposal.title + proposal.meta.label} proposal={proposal} />
          ) : isSection ? (
            <SectionPage ds={ds} section={tab as TokenSection} />
          ) : (
            <LibraryPage ds={ds} tab={tab} />
          )}
        </div>
      </main>
    </div>
  )
}

function Sidebar({ ds, onClose }: { ds: DesignSystem; onClose: () => void }) {
  const tab = useDsEditor((s) => s.tab)
  const setTab = useDsEditor((s) => s.setTab)
  const setProposal = useDsEditor((s) => s.setProposal)
  const previewId = useDsEditor((s) => s.previewScreenId)
  const setPreview = useDsEditor((s) => s.setPreviewScreen)
  const screens = usePreviewScreens(0)
  const samples = usePreviewScreens(3)
  const usage = useTokenUsage()
  const n = counts(ds)
  const go = (t: EditorTab) => {
    setProposal(null)
    setTab(t)
  }
  const item = (t: EditorTab, label: string) => (
    <button
      key={t}
      aria-current={t === tab ? 'page' : undefined}
      onClick={() => go(t)}
      className={cn(
        'flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-ui-lg',
        t === tab ? 'bg-panel-hover text-ink' : 'text-ink-2 hover:bg-panel-2',
      )}
    >
      <span className={t === tab ? 'text-ink' : 'text-ink-3'}>{ICONS[t]}</span>
      <span className="flex-1 truncate text-left">{label}</span>
      {n[t] !== undefined && <span className="text-ui text-ink-3 tabular-nums">{n[t]}</span>}
    </button>
  )

  return (
    <nav
      aria-label="Design system sections"
      className="m-2 flex w-[248px] shrink-0 flex-col rounded-xl border border-line bg-panel"
    >
      <div className="border-b border-line p-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 shrink-0 text-ink-2" />
          <CommitInput
            label="Design system name"
            value={ds.name}
            className="h-6 flex-1 bg-transparent px-1 text-ui-lg font-semibold"
            onCommit={(name) =>
              name.trim() && useProject.getState().updateDesignSystem({ name: name.trim() })
            }
          />
          <Button variant="ghost" size="icon" aria-label="Close design system" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="mt-1 flex items-center gap-1.5 pl-1 text-ui text-ink-3">
          <span className="h-1.5 w-1.5 rounded-full bg-ok" />
          {usage && usage.pages
            ? `Used on ${usage.pages} ${usage.pages === 1 ? 'page' : 'pages'} · ${usage.layers} layers`
            : 'No pages yet'}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
        {item('overview', 'Overview')}
        {ALL_SECTIONS.map((s) => item(s, SECTION_NAV[s]))}
        <div className="px-2 pb-1 pt-4 text-ui text-ink-3">Library</div>
        {item('presets', 'Presets & saved')}
        {item('import', 'Import')}
        {item('export', 'DESIGN.md')}
        {item('guidelines', 'Guidelines')}
        {item('history', 'History')}
        <div className="px-2 pb-1 pt-4 text-ui text-ink-3">
          {screens.some((s) => !s.sample) ? 'Pages using this system' : 'Sample pages'}
        </div>
        {(screens.length ? screens : samples).map((s, i) => {
          const active = previewId ? previewId === s.id : i === 0
          return (
            <button
              key={s.id}
              aria-pressed={active}
              title="Preview changes on this page"
              onClick={() => setPreview(s.id)}
              className={cn(
                'flex h-7 w-full items-center gap-2.5 rounded-md px-2 text-ui-md',
                active ? 'text-ink' : 'text-ink-2 hover:bg-panel-2',
              )}
            >
              <FileText className="h-3.5 w-3.5 text-ink-3" />
              <span className="truncate">{s.name}</span>
            </button>
          )
        })}
      </div>
      <div className="flex items-center justify-between border-t border-line px-3 py-2.5">
        <button
          className="flex items-center gap-2 text-ui-lg text-ink hover:text-brand"
          onClick={() => go('export')}
        >
          <Download className="h-4 w-4" /> Export tokens
        </button>
        <span className="text-ui text-ink-3">Saved {timeAgo(ds.updatedAt)}</span>
      </div>
    </nav>
  )
}

function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[20px] font-semibold leading-7 text-ink">{title}</h1>
        <p className="text-ui-lg text-ink-2">{subtitle}</p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

function sectionSubtitle(ds: DesignSystem, s: TokenSection): string {
  const t = ds.tokens
  switch (s) {
    case 'colors':
      return `${Object.keys(t.colors).length} semantic tokens · ${t.darkColors ? 'light and dark modes' : 'light mode'}`
    case 'typography':
      return `${t.typography.fonts.display.family} / ${t.typography.fonts.sans.family} · ${t.typography.baseSize}px base · ratio ${t.typography.scaleRatio}`
    case 'spacing':
      return `Base unit ${t.spacing.unit}px · ${t.spacing.density}`
    case 'radius':
      return `${Object.keys(t.radius).length} radius tokens · md ${t.radius.md}`
    case 'shadows':
      return `${Object.keys(t.shadows).length} elevation levels`
    case 'components':
      return 'Recipes for buttons, inputs, cards, badges and nav links'
  }
}

function SectionPage({ ds, section }: { ds: DesignSystem; section: TokenSection }) {
  const sectionTab = useDsEditor((s) => s.sectionTab)
  const setSectionTab = useDsEditor((s) => s.setSectionTab)
  const t = ds.tokens
  return (
    <>
      <PageHeader
        title={SECTION_NAV[section]}
        subtitle={sectionSubtitle(ds, section)}
        actions={
          <Button
            variant="outline"
            className="text-violet-300"
            onClick={() => setSectionTab('variants')}
          >
            <Sparkles className="h-3.5 w-3.5 text-violet-400" /> Make variants
          </Button>
        }
      />
      <div className="mb-4 flex items-center justify-between border-b border-line">
        <Tabs<SectionTab>
          aria-label={`${SECTION_NAV[section]} views`}
          value={sectionTab}
          onValueChange={setSectionTab}
          items={[
            { value: 'tokens', label: 'Tokens' },
            { value: 'variants', label: 'Variants' },
            { value: 'history', label: 'History' },
          ]}
        />
        {section === 'spacing' && (
          <SegmentedControl
            aria-label="Density"
            size="sm"
            value={t.spacing.density}
            onValueChange={(v) => patchTokens((d) => void (d.spacing.density = v))}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'spacious', label: 'Spacious' },
            ]}
          />
        )}
      </div>
      {sectionTab === 'tokens' && <SectionTokens section={section} tokens={t} />}
      {sectionTab === 'variants' && <VariantsBlock key={section} section={section} />}
      {sectionTab === 'history' && <HistoryList ds={ds} section={section} />}
    </>
  )
}

function SectionTokens({
  section,
  tokens,
}: {
  section: TokenSection
  tokens: DesignSystem['tokens']
}) {
  switch (section) {
    case 'colors':
      return (
        <>
          <ColorEditor tokens={tokens} />
          <LivePreview tokens={tokens} />
        </>
      )
    case 'typography':
      return <TypographyEditor tokens={tokens} />
    case 'spacing':
      return (
        <>
          <SpacingEditor tokens={tokens} />
          <LivePreview tokens={tokens} />
        </>
      )
    case 'radius':
      return (
        <>
          <RadiusEditor tokens={tokens} />
          <LivePreview tokens={tokens} />
        </>
      )
    case 'shadows':
      return <ShadowEditor tokens={tokens} />
    case 'components':
      return <ComponentEditor tokens={tokens} />
  }
}

/** The chosen page with the current tokens, so edits show on a real screen. */
function LivePreview({ tokens }: { tokens: DesignSystem['tokens'] }) {
  const screen = usePreviewScreen()
  return (
    <section className="mt-5">
      <div className="mb-2 text-ui-md text-ink-2">
        Preview <span className="text-ink-3">· {screen.name}</span>
      </div>
      <ScreenPreview
        html={screen.html}
        tokens={tokens}
        width={screen.width}
        height={Math.min(screen.height, screen.width * 0.62)}
        displayWidth={780}
      />
    </section>
  )
}

function LibraryPage({ ds, tab }: { ds: DesignSystem; tab: EditorTab }) {
  const setTab = useDsEditor((s) => s.setTab)
  switch (tab) {
    case 'presets':
      return (
        <>
          <PageHeader
            title="Presets & saved"
            subtitle={`Switch to one of your design systems or ${PRESETS.length} presets`}
          />
          <PresetsPanel />
        </>
      )
    case 'import':
      return (
        <>
          <PageHeader
            title="Import"
            subtitle="From a website, its page source, a DESIGN.md or a tokens file"
          />
          <ImportPanel />
        </>
      )
    case 'export':
      return (
        <>
          <PageHeader
            title="DESIGN.md"
            subtitle="Export for Stitch, Bolt and coding agents, or as tokens.json and theme.css"
          />
          <ExportPanel ds={ds} />
        </>
      )
    case 'guidelines':
      return (
        <>
          <PageHeader
            title="Guidelines"
            subtitle={`${ds.guidelines.length} rules the AI follows on every screen`}
          />
          <GuidelinesPanel ds={ds} />
        </>
      )
    case 'history':
      return (
        <>
          <PageHeader title="History" subtitle={`${ds.history?.length ?? 0} saved versions`} />
          <HistoryList ds={ds} />
        </>
      )
    default:
      return (
        <>
          <PageHeader
            title="Overview"
            subtitle="Change the whole system at once, or open a section"
            actions={
              <>
                <SaveToLibraryButton system={ds} />
                <Button variant="outline" onClick={() => setTab('presets')}>
                  <Layers className="h-3.5 w-3.5" /> Presets
                </Button>
              </>
            }
          />
          <Summary ds={ds} />
          <div className="mt-5">
            <VariantsBlock />
          </div>
          {(ds.history?.length ?? 0) > 0 && (
            <section className="mt-6">
              <div className="mb-2 flex items-center justify-between text-ui-md text-ink-2">
                Recent versions
                <button
                  className="text-ui text-brand hover:underline"
                  onClick={() => setTab('history')}
                >
                  See all
                </button>
              </div>
              <HistoryList ds={{ ...ds, history: ds.history!.slice(-4) }} />
            </section>
          )}
        </>
      )
  }
}

function Summary({ ds }: { ds: DesignSystem }) {
  const setTab = useDsEditor((s) => s.setTab)
  const t = ds.tokens
  const card = 'rounded-xl border border-line bg-panel p-3 text-left hover:border-line-strong'
  return (
    <div className="grid grid-cols-3 gap-3">
      <button className={card} onClick={() => setTab('colors', 'tokens')}>
        <div className="mb-2 text-ui-md text-ink-2">Colour</div>
        <div className="flex overflow-hidden rounded-md">
          {(['background', 'surface', 'primary', 'accent', 'foreground'] as const).map((k) => (
            <span key={k} className="h-8 flex-1" style={{ background: t.colors[k] }} />
          ))}
        </div>
      </button>
      <button className={card} onClick={() => setTab('typography', 'tokens')}>
        <div className="mb-2 text-ui-md text-ink-2">Typography</div>
        <div className="truncate text-ui-lg text-ink">{t.typography.fonts.display.family}</div>
        <div className="truncate text-ui text-ink-3">
          {t.typography.fonts.sans.family} · {t.typography.baseSize}px
        </div>
      </button>
      <button className={card} onClick={() => setTab('radius', 'tokens')}>
        <div className="mb-2 text-ui-md text-ink-2">Shape</div>
        <div className="flex items-end gap-2">
          {(['sm', 'md', 'lg', 'xl'] as const).map((k) => (
            <span
              key={k}
              className="h-7 w-7 border-2 border-ink-3"
              style={{ borderRadius: t.radius[k] }}
            />
          ))}
        </div>
      </button>
    </div>
  )
}

/**
 * Mounts the editor when the UI store says the design system is open. Mount
 * one in App (`<DesignSystemEditorHost />`) so it opens from anywhere and
 * keeps the chat visible on the right; the panel mounts a fallback host
 * (`inPanel`) that only renders when no App host exists.
 */
export function DesignSystemEditorHost({ inPanel = false }: { inPanel?: boolean }) {
  const open = useUI((s) => s.designSystem.open)
  const close = useUI((s) => s.closeDesignSystem)
  const rightWidth = useUI((s) => s.rightPanelWidth)
  const docked = useSettings((s) => s.settings.ui?.dockPanels ?? false)
  const clearProposal = useDsEditor((s) => s.setProposal)
  const id = useId()
  const owner = useDsEditor((s) => s.hosts[0]?.id === id)
  useEffect(() => useDsEditor.getState().registerHost(id, inPanel ? 0 : 1), [id, inPanel])
  useEffect(() => {
    // Keep the chat beside the editor, as in the frames (only when the panel isn't the host).
    if (open && owner && !inPanel) useUI.getState().setRightPanel('chat')
  }, [open, owner, inPanel])
  if (!open || !owner || typeof document === 'undefined') return null
  return createPortal(
    <div
      role="dialog"
      aria-label="Design system"
      className="fixed bottom-0 left-0 top-10 z-40 border-t border-line"
      style={{ right: editorRightInset({ inPanel, docked, rightWidth }) }}
    >
      <DesignSystemEditor
        onClose={() => {
          clearProposal(null)
          close()
        }}
      />
    </div>,
    document.body,
  )
}
