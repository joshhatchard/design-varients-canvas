import { exportDesignMd } from '@shared/design-system/designmd'
import { PRESETS } from '@shared/design-system/presets'
import { diffTokens } from '@shared/design-system/diff'
import type { SiteImportResult } from '@shared/design-system/site-import'
import type { DesignSystem, DesignTokens } from '@shared/types'
import { Check, Copy, Download, Globe, Plus, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { useDesignSystemGroups } from '../../../app/projects-list'
import { Button } from '../../../components/ui/button'
import { Input, Textarea } from '../../../components/ui/input'
import { emit } from '../../../lib/event-bus'
import { cn } from '../../../lib/utils'
import { useProject } from '../../../state/project-store'
import { systemLabel, systemSummary } from '../../home/design-systems'
import {
  importFromPastedSource,
  importProposal,
  presetProposal,
  savedSystemProposal,
  showProposal,
  importFromUrl,
  parseDesignFile,
  saveDesignMd,
  saveThemeCss,
  saveTokensJson,
  setGuidelines,
} from '../actions'
import { useDesignSystemLibrary } from '../library'
import { SectionTitle } from './fields'

function Swatches({ tokens, className }: { tokens: DesignTokens; className?: string }) {
  return (
    <div className={cn('flex overflow-hidden rounded', className)}>
      {(['background', 'surface', 'primary', 'accent', 'foreground'] as const).map((k) => (
        <span key={k} className="h-5 flex-1" style={{ background: tokens.colors[k] }} />
      ))}
    </div>
  )
}

/* ---------------- Presets ---------------- */

function SavedSystems() {
  const library = useDesignSystemLibrary()
  const groups = useDesignSystemGroups()
  const projectId = useProject((s) => s.project?.id)
  const tokens = useProject((s) => s.project?.designSystem.tokens)
  if (!tokens) return null
  // Leave out systems that would change nothing here.
  const hasChanges = (system: DesignSystem, includeGuidelines = false) => {
    const proposal = savedSystemProposal(system, includeGuidelines)
    return proposal.guidelines !== undefined || diffTokens(tokens, proposal.after).length > 0
  }
  const others = groups
    .filter((g) => g.projects.some((p) => p.id !== projectId))
    .map((g) => g.system)
    .filter((system) => hasChanges(system))
  return (
    <>
      <SystemChoices
        title="Library"
        systems={library.filter((system) => hasChanges(system, true))}
        includeGuidelines
      />
      <SystemChoices title="Your design systems" systems={others} />
    </>
  )
}

function SystemChoices({
  title,
  systems,
  includeGuidelines = false,
}: {
  title: string
  systems: DesignSystem[]
  includeGuidelines?: boolean
}) {
  if (!systems.length) return null
  return (
    <section className="mb-5">
      <SectionTitle>{title}</SectionTitle>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
        {systems.map((system) => (
          <button
            key={system.id}
            onClick={() => showProposal(savedSystemProposal(system, includeGuidelines))}
            className="rounded-xl border border-line bg-panel-2/40 p-2.5 text-left hover:border-brand/60 hover:bg-panel-hover"
          >
            <Swatches tokens={system.tokens} />
            <div className="mt-2 truncate text-ui-lg font-medium text-ink">
              {systemLabel(system)}
            </div>
            <div className="truncate text-ui text-ink-3">{systemSummary(system)}</div>
          </button>
        ))}
      </div>
    </section>
  )
}

export function PresetsPanel() {
  return (
    <div>
      <SavedSystems />
      <p className="mb-3 text-ui-md text-ink-2">
        Start from a preset, then tune it. Pick one to compare it with your system on a real screen
        before applying.
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
        {PRESETS.map((p) => {
          return (
            <button
              key={p.id}
              onClick={() => {
                const proposal = presetProposal(p.id)
                if (proposal) showProposal(proposal)
              }}
              className="rounded-xl border border-line bg-panel-2/40 p-2.5 text-left hover:border-brand/60 hover:bg-panel-hover"
            >
              <Swatches tokens={p.tokens} />
              <div className="mt-2 text-ui-lg font-medium text-ink">{p.name}</div>
              <div className="text-ui text-ink-3">{p.description}</div>
              <div className="mt-1 truncate text-ui text-ink-3">
                {p.tokens.typography.fonts.display.family} / {p.tokens.typography.fonts.sans.family}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ---------------- Import ---------------- */

function SiteReport({ result }: { result: SiteImportResult }) {
  const { report } = result
  return (
    <div className="mt-2 rounded-md bg-panel-2 p-2 text-ui text-ink-2">
      <div className="flex flex-wrap gap-1">
        {report.palette.map((c) => (
          <span
            key={c}
            title={c}
            className="h-4 w-4 rounded-sm border border-line"
            style={{ background: c }}
          />
        ))}
      </div>
      {report.fonts.length > 0 && <div className="mt-1.5">Fonts: {report.fonts.join(', ')}</div>}
      <div className="mt-1">
        {Object.entries(report.roles)
          .map(([role, src]) => `${role} from ${src}`)
          .join(' · ')}
      </div>
      {report.notes.map((n) => (
        <div key={n} className="mt-1 text-ink-3">
          {n}
        </div>
      ))}
    </div>
  )
}

export function ImportPanel() {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [site, setSite] = useState<SiteImportResult | null>(null)
  const [source, setSource] = useState('')
  const [fileText, setFileText] = useState('')
  const [fileMsg, setFileMsg] = useState<string | null>(null)

  const showSite = (r: SiteImportResult, label: string) => {
    setSite(r)
    showProposal(importProposal(label, r.tokens, r.report.notes[0] ?? 'Read from the site'))
  }

  const runUrl = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await importFromUrl(url)
      showSite(r, `Imported from ${new URL(/^https?:/i.test(url) ? url : `https://${url}`).host}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const runFile = () => {
    const r = parseDesignFile(fileText)
    setFileMsg(
      r.source === 'tokens'
        ? 'Read the full token set.'
        : r.found.length
          ? `Read ${r.found.length} colours${r.guidelines.length ? ` and ${r.guidelines.length} guidelines` : ''}; other values kept.`
          : 'Found no tokens in that text.',
    )
    showProposal(
      importProposal(
        r.name ? `Imported ${r.name}` : 'Imported file',
        r.tokens,
        r.source === 'tokens' ? 'From a token file' : 'From DESIGN.md',
        r.guidelines,
      ),
    )
  }

  const loadFile = async (file: File | undefined) => {
    if (file) setFileText(await file.text())
  }

  return (
    <div>
      <SectionTitle>From a website</SectionTitle>
      <div className="flex gap-1.5">
        <Input
          aria-label="Website address"
          placeholder="stripe.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && url && void runUrl()}
        />
        <Button variant="primary" disabled={!url || busy} onClick={() => void runUrl()}>
          <Globe className="h-3 w-3" /> {busy ? 'Reading…' : 'Import'}
        </Button>
      </div>
      <p className="mt-1 text-ui text-ink-3">
        Reads the page's colours, fonts, corners and shadows. Nothing is sent anywhere else.
      </p>
      {error && (
        <div role="alert" className="mt-2 text-ui-md text-danger">
          {error}
        </div>
      )}
      <details className="mt-2 text-ui-md text-ink-2">
        <summary className="cursor-pointer text-ink-3">Paste page source instead</summary>
        <Textarea
          aria-label="Page source"
          rows={5}
          className="mt-1.5 font-mono text-ui"
          placeholder="Paste the page's HTML (and any CSS) here"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
        <Button
          className="mt-1.5"
          size="sm"
          disabled={!source.trim()}
          onClick={() => showSite(importFromPastedSource(source), 'Imported from page source')}
        >
          Read source
        </Button>
      </details>
      {site && <SiteReport result={site} />}

      <SectionTitle>DESIGN.md or tokens JSON</SectionTitle>
      <Textarea
        aria-label="Design file"
        rows={6}
        className="font-mono text-ui"
        placeholder="Paste a DESIGN.md or design-tokens.json"
        value={fileText}
        onChange={(e) => setFileText(e.target.value)}
      />
      <div className="mt-1.5 flex gap-1.5">
        <Button size="sm" disabled={!fileText.trim()} onClick={runFile}>
          Read file
        </Button>
        <label className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[5px] bg-panel-2 px-2 text-ui-md text-ink hover:bg-panel-hover">
          <Upload className="h-3 w-3" /> Open file…
          <input
            type="file"
            accept=".md,.markdown,.json,.txt"
            className="hidden"
            onChange={(e) => void loadFile(e.target.files?.[0])}
          />
        </label>
      </div>
      {fileMsg && <div className="mt-1.5 text-ui text-ink-2">{fileMsg}</div>}
    </div>
  )
}

/* ---------------- Export ---------------- */

export function ExportPanel({ ds }: { ds: DesignSystem }) {
  const [copied, setCopied] = useState(false)
  const md = exportDesignMd(ds)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(md)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      emit({ type: 'toast', level: 'error', message: "Couldn't copy to the clipboard" })
    }
  }
  const save = (fn: () => Promise<string | null>) => () =>
    void fn().then(
      (where) => where && emit({ type: 'toast', level: 'success', message: `Saved ${where}` }),
    )
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        <Button variant="primary" onClick={save(saveDesignMd)}>
          <Download className="h-3 w-3" /> Save DESIGN.md
        </Button>
        <Button onClick={() => void copy()}>
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{' '}
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button onClick={save(saveTokensJson)}>tokens.json</Button>
        <Button onClick={save(saveThemeCss)}>theme.css</Button>
      </div>
      <p className="mt-2 text-ui text-ink-3">
        DESIGN.md works with Stitch, Bolt and coding agents. Its token block re-imports exactly.
      </p>
      <pre className="mt-2 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md bg-panel-2 p-3 font-mono text-ui text-ink-2 select-text">
        {md}
      </pre>
    </div>
  )
}

/* ---------------- Guidelines ---------------- */

export function GuidelinesPanel({ ds }: { ds: DesignSystem }) {
  const [text, setText] = useState('')
  const items = ds.guidelines.map((g) => g.text)
  const add = () => {
    if (!text.trim()) return
    setGuidelines([...items, text.trim()])
    setText('')
  }
  return (
    <div>
      <p className="mb-3 text-ui-md text-ink-2">
        Rules the AI follows on every screen, like "buttons are always pill shaped" or "no stock
        photos".
      </p>
      <ul className="space-y-1">
        {items.map((g, i) => (
          <li
            key={ds.guidelines[i]!.id}
            className="flex items-start gap-2 rounded-md bg-panel-2 px-2 py-1.5 text-ui-md text-ink"
          >
            <span className="flex-1">{g}</span>
            <button
              aria-label={`Remove guideline ${i + 1}`}
              className="text-ink-3 hover:text-danger"
              onClick={() => setGuidelines(items.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-1.5">
        <Input
          aria-label="New guideline"
          placeholder="Add a rule"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button onClick={add} disabled={!text.trim()}>
          <Plus className="h-3 w-3" /> Add
        </Button>
      </div>
    </div>
  )
}
