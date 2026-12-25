import { useEffect, useRef, useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { screenHtmlDocument } from '@shared/export/html'
import { fileSafeName } from '@shared/export/names'
import {
  PROJECT_FILE_EXTENSION,
  PROJECT_FILE_MIME,
  serializeProjectFile,
} from '@shared/persistence/project-file'
import type { Project, ScreenId } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Checkbox } from '../../components/ui/checkbox'
import { Dialog } from '../../components/ui/dialog'
import { SegmentedControl } from '../../components/ui/segmented'
import { Spinner } from '../../components/ui/spinner'
import { emit, useAppEvent } from '../../lib/event-bus'
import { getBridge } from '../../platform'
import { currentVariant, useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { renderOffscreen } from './render'
import { runExport, type ExportFormat } from './run-export'
import { useThumbnails } from './thumbnails'

type Format = ExportFormat | 'project'

const FORMATS: { value: Format; label: string; help: string }[] = [
  {
    value: 'react',
    label: 'React',
    help: 'A Vite + React + Tailwind project: one component per screen and your design system as the theme. Run it with npm install, then npm run dev.',
  },
  {
    value: 'html',
    label: 'HTML',
    help: 'One self-contained HTML file per screen with compiled CSS. Opens in any browser, offline.',
  },
  {
    value: 'png',
    label: 'PNG',
    help: 'An image of each screen, at the size it has on the canvas.',
  },
  {
    value: 'figma',
    label: 'Figma',
    help: 'A .figma.json file for the Variant Figma plugin (plugins/figma in the repo), which builds editable frames with your tokens as Figma variables.',
  },
  {
    value: 'project',
    label: 'Project',
    help: 'The whole project (screens, variants, design system, chat) as a .variant.json file to back up or move to another computer.',
  },
]

const SCALES = [
  { value: '1', label: '1×' },
  { value: '2', label: '2×' },
  { value: '3', label: '3×' },
] as const

const isReady = (p: Project, id: ScreenId) => {
  const v = currentVariant(p.screens.find((s) => s.id === id))
  return !!v?.html && v.status === 'ready'
}

/**
 * Export dialog: pick a format and screens, then save through the platform
 * bridge (native save dialog on desktop, a download on the web). The body
 * mounts fresh on every open, so it starts from Settings → Export and the
 * current selection each time.
 */
export function ExportDialog() {
  const open = useUI((s) => s.exportOpen)
  const setOpen = useUI((s) => s.setExportOpen)
  const project = useProject((s) => s.project)
  const preselect = useRef<ScreenId[] | null>(null)
  // Home-card thumbnails ride along here because this component is always mounted.
  useThumbnails()

  // Other features can open the dialog for specific screens.
  useAppEvent('export/open', (e) => {
    preselect.current = e.screenIds ?? null
    setOpen(true)
  })

  if (!open || !project) return null
  return (
    <ExportDialogBody
      project={project}
      takePreselect={() => {
        const ids = preselect.current
        preselect.current = null
        return ids
      }}
      onClose={() => setOpen(false)}
    />
  )
}

/** Screens to start with: the requested ones, the canvas selection, or every finished screen. */
function initialSelection(project: Project, asked: ScreenId[] | null): ScreenId[] {
  const ui = useUI.getState().selectedScreenIds
  const ask = asked ?? (ui.length ? ui : null)
  const ready = project.screens.filter((s) => isReady(project, s.id)).map((s) => s.id)
  return ask ? ask.filter((id) => ready.includes(id)) : ready
}

function ExportDialogBody({
  project,
  takePreselect,
  onClose,
}: {
  project: Project
  takePreselect: () => ScreenId[] | null
  onClose: () => void
}) {
  // Settings → Export sets the defaults; the dialog can still change them per export.
  const defaults = useSettings((s) => s.settings.export)
  const [format, setFormat] = useState<Format>(defaults.format === 'html' ? 'html' : 'react')
  const [withTokens, setWithTokens] = useState(defaults.includeDesignTokens ?? true)
  const [selected, setSelected] = useState<ScreenId[]>(() =>
    initialSelection(project, takePreselect()),
  )
  const [embedFonts, setEmbedFonts] = useState(true)
  const [previews, setPreviews] = useState(false)
  const [scale, setScale] = useState<'1' | '2' | '3'>('2')
  const [fullPage, setFullPage] = useState(true)
  const [dark, setDark] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  // Cancel a running export if the dialog goes away.
  useEffect(() => () => abort.current?.abort(), [])

  const close = () => {
    abort.current?.abort()
    onClose()
  }
  const setOpen = (o: boolean) => !o && onClose()

  const hasDark = !!project.designSystem.tokens.darkColors
  const needsScreens = format !== 'project'
  const info = FORMATS.find((f) => f.value === format)!
  const allReady = project.screens.filter((s) => isReady(project, s.id))

  const doExport = async () => {
    setError(null)
    const bridge = getBridge()
    if (format === 'project') {
      const data = new TextEncoder().encode(serializeProjectFile(project, 'Variant'))
      const saved = await bridge.files.saveAs(
        `${fileSafeName(project.name)}${PROJECT_FILE_EXTENSION}`,
        data,
        PROJECT_FILE_MIME,
      )
      if (saved) {
        emit({ type: 'toast', level: 'success', message: 'Project file saved.' })
        setOpen(false)
      }
      return
    }
    const ac = new AbortController()
    abort.current = ac
    setBusy('Starting…')
    try {
      const res = await runExport({
        project,
        screenIds: project.screens.filter((s) => selected.includes(s.id)).map((s) => s.id),
        format,
        dark: dark && hasDark,
        html: { embedFonts },
        png: { scale: Number(scale), fullPage },
        react: { includePreviews: previews, includeDesignTokens: withTokens },
        fileNaming: defaults.fileNaming,
        signal: ac.signal,
        onProgress: (done, total, label) =>
          setBusy(total > 1 ? `${label} (${Math.min(done + 1, total)} of ${total})` : label),
      })
      if (ac.signal.aborted) return
      setBusy('Saving…')
      const saved = await bridge.files.saveAs(res.fileName, res.data, res.mime)
      if (!saved) return
      for (const w of res.warnings) emit({ type: 'toast', level: 'info', message: w })
      emit({ type: 'toast', level: 'success', message: `Exported ${res.fileName}` })
      setOpen(false)
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError((e as Error)?.message ?? String(e))
    } finally {
      setBusy(null)
      abort.current = null
    }
  }

  /** Copies one screen as self-contained HTML, for HTML-to-Figma plugins or a quick paste. */
  const copyHtml = async () => {
    const screen = project.screens.find((s) => s.id === selected[0])
    const v = currentVariant(screen)
    if (!screen || !v?.html) return
    setBusy('Preparing HTML…')
    try {
      const tokens = project.designSystem.tokens
      const useDark = dark && hasDark
      let css: string | undefined
      try {
        const r = await renderOffscreen({
          html: v.html,
          tokens,
          width: screen.frame.width,
          height: screen.frame.height,
          dark: useDark,
        })
        css = r.css
        r.dispose()
      } catch {
        /* falls back to the CDN build */
      }
      const html = screenHtmlDocument({
        title: screen.name,
        html: v.html,
        tokens,
        css,
        dark: useDark,
      })
      await navigator.clipboard.writeText(html)
      emit({
        type: 'toast',
        level: 'success',
        message: 'HTML copied. Paste it into an HTML-to-Figma plugin to get editable layers.',
      })
    } catch {
      setError("Couldn't copy to the clipboard.")
    } finally {
      setBusy(null)
    }
  }

  const toggle = (id: ScreenId, on: boolean) =>
    setSelected((cur) => (on ? [...cur, id] : cur.filter((x) => x !== id)))

  return (
    <Dialog
      open
      onClose={close}
      title="Export"
      size="sm"
      footer={
        <div className="flex w-full items-center gap-2">
          {busy ? (
            <span className="flex min-w-0 flex-1 items-center gap-2 text-ui-md text-ink-2">
              <Spinner className="h-3.5 w-3.5" label={busy} />
              <span className="truncate" data-testid="export-progress">
                {busy}
              </span>
            </span>
          ) : (
            <span className="flex-1" />
          )}
          {format === 'html' && selected.length === 1 && !busy && (
            <Button variant="ghost" onClick={copyHtml} title="Copy this screen as HTML">
              <Copy className="h-3.5 w-3.5" /> Copy HTML
            </Button>
          )}
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={doExport}
            disabled={!!busy || (needsScreens && selected.length === 0)}
            data-testid="export-confirm"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-4" data-testid="export-dialog">
        <SegmentedControl
          aria-label="Export format"
          value={format}
          onValueChange={setFormat}
          options={FORMATS.map((f) => ({ value: f.value, label: f.label }))}
          className="w-full"
        />
        <p className="text-ui-md text-ink-2">{info.help}</p>

        {needsScreens && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-ui-md font-medium text-ink">
                Screens <span className="text-ink-3">({selected.length})</span>
              </h3>
              {allReady.length > 1 && (
                <button
                  className="text-ui-sm text-brand hover:underline"
                  onClick={() =>
                    setSelected(
                      selected.length === allReady.length ? [] : allReady.map((s) => s.id),
                    )
                  }
                >
                  {selected.length === allReady.length ? 'Select none' : 'Select all'}
                </button>
              )}
            </div>
            <div className="max-h-48 space-y-1.5 overflow-auto rounded-md border border-line p-2">
              {project.screens.length === 0 && (
                <p className="text-ui-md text-ink-3">No screens yet.</p>
              )}
              {project.screens.map((s) => {
                const ready = isReady(project, s.id)
                return (
                  <Checkbox
                    key={s.id}
                    checked={selected.includes(s.id)}
                    onCheckedChange={(on) => toggle(s.id, on)}
                    disabled={!ready}
                    label={s.name}
                    description={ready ? undefined : 'No finished design yet'}
                  />
                )
              })}
            </div>
          </section>
        )}

        {format === 'react' && (
          <Checkbox
            checked={withTokens}
            onCheckedChange={setWithTokens}
            label="Include design tokens"
            description="Theme CSS and design-tokens.json, so the code keeps your colours, type and spacing."
          />
        )}
        {format === 'react' && (
          <Checkbox
            checked={previews}
            onCheckedChange={setPreviews}
            label="Include PNG previews"
            description="Adds an image of each screen under previews/."
          />
        )}
        {format === 'html' && (
          <Checkbox
            checked={embedFonts}
            onCheckedChange={setEmbedFonts}
            label="Embed fonts"
            description="Works fully offline. Makes each file a few hundred KB larger."
          />
        )}
        {format === 'png' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-ui-md text-ink">Scale</span>
              <SegmentedControl
                aria-label="Image scale"
                size="sm"
                value={scale}
                onValueChange={setScale}
                options={SCALES}
              />
            </div>
            <Checkbox
              checked={fullPage}
              onCheckedChange={setFullPage}
              label="Whole page"
              description="Off: only the part that fits the frame."
            />
          </div>
        )}
        {hasDark && (format === 'html' || format === 'png') && (
          <Checkbox checked={dark} onCheckedChange={setDark} label="Use dark colours" />
        )}

        {error && (
          <p role="alert" className="text-ui-md text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
