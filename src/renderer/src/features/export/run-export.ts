import { googleFontsUrl } from '@shared/design-system/css'
import { htmlIndexDocument, screenHtmlDocument } from '@shared/export/html'
import { fileSafeName, uniqueScreenNames } from '@shared/export/names'
import { buildViteStarter } from '@shared/export/vite-starter'
import { buildZip } from '@shared/export/zip'
import { isMicroflow, type Project, type Screen, type ScreenId } from '@shared/types'
import { currentVariant } from '../../state/project-store'
import { exportFileName } from '../settings/export-naming'
import {
  FIGMA_EXPORT_FORMAT,
  FIGMA_EXPORT_VERSION,
  tokensForFigma,
  type FigmaExport,
  type FScreen,
} from '@shared/export/figma-format'
import { bytesToBase64, embedGoogleFonts } from './fonts'
import { captureForFigma, type CaptureOptions } from './figma-capture'
import { screenToPng, type PngOptions } from './png'
import { renderOffscreen, type RenderOptions, type RenderedScreen } from './render'

/**
 * Export orchestration: picks each screen's current variant, renders it when
 * the format needs real CSS or pixels, and packages the result as one file
 * (a single .html / .png) or a .zip.
 */
export type ExportFormat = 'react' | 'html' | 'png' | 'figma'

export interface ExportRequest {
  project: Project
  /** Screens to export, in canvas order. Empty means all. */
  screenIds?: ScreenId[]
  format: ExportFormat
  /** Render with the design system's dark colours. */
  dark?: boolean
  html?: { embedFonts?: boolean }
  png?: Pick<PngOptions, 'scale' | 'fullPage'>
  react?: { includePreviews?: boolean; includeDesignTokens?: boolean }
  /** File names for screens (Settings → Export): LandingPage or landing-page. Default kebab for HTML/PNG, pascal for React. */
  fileNaming?: 'pascal' | 'kebab'
  onProgress?: (done: number, total: number, label: string) => void
  signal?: AbortSignal
}

export interface ExportResult {
  fileName: string
  mime: string
  data: Uint8Array
  /** Screens skipped or degraded, in plain words, for a toast. */
  warnings: string[]
}

export interface ExportDeps {
  render: (o: RenderOptions) => Promise<RenderedScreen>
  capture?: (s: RenderedScreen, o: CaptureOptions) => Promise<FScreen>
  toPng: (s: RenderedScreen, o: PngOptions) => Promise<Uint8Array>
  embedFonts: (url: string) => Promise<string | null>
}

const defaultDeps: ExportDeps = {
  render: renderOffscreen,
  toPng: screenToPng,
  embedFonts: (url) => embedGoogleFonts(url),
  capture: captureForFigma,
}

interface Job {
  screen: Screen
  html: string
  /** A microflow's prototype script (HTML export plays it). */
  script?: string
  slug: string
  component: string
}

const fileBaseFor =
  (naming: ExportRequest['fileNaming']) =>
  (name: string): string =>
    naming ? exportFileName(name, naming).replace(/\.tsx$/, '') : fileSafeName(name, 'screen')

function jobsFor(req: ExportRequest, warnings: string[]): Job[] {
  const wanted = req.screenIds?.length ? new Set(req.screenIds) : null
  const screens = req.project.screens.filter((s) => !wanted || wanted.has(s.id))
  const names = uniqueScreenNames(screens, fileBaseFor(req.fileNaming))
  const jobs: Job[] = []
  for (const s of screens) {
    const v = currentVariant(s)
    if (!v?.html || v.status !== 'ready') {
      warnings.push(`${s.name} has no finished design yet, so it was skipped.`)
      continue
    }
    jobs.push({
      screen: s,
      html: v.html,
      ...(isMicroflow(s) && v.script ? { script: v.script } : {}),
      ...names.get(s.id)!,
    })
  }
  return jobs
}

function check(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError')
}

export async function runExport(
  req: ExportRequest,
  deps: ExportDeps = defaultDeps,
): Promise<ExportResult> {
  const warnings: string[] = []
  const jobs = jobsFor(req, warnings)
  if (jobs.length === 0) throw new Error('Nothing to export yet: no screen has a finished design.')
  const base = fileSafeName(req.project.name)
  const tokens = req.project.designSystem.tokens
  const total = jobs.length
  const progress = (done: number, label: string) => req.onProgress?.(done, total, label)

  const withRender = async <T>(job: Job, fn: (r: RenderedScreen) => Promise<T>): Promise<T> => {
    const r = await deps.render({
      html: job.html,
      tokens,
      width: job.screen.frame.width,
      height: job.screen.frame.height,
      dark: req.dark,
    })
    try {
      return await fn(r)
    } finally {
      r.dispose()
    }
  }

  const fontsUrl = googleFontsUrl(tokens)
  const needFonts =
    req.format === 'png' || (req.format === 'html' && req.html?.embedFonts !== false)
  const fontCss = needFonts && fontsUrl ? await deps.embedFonts(fontsUrl) : null
  if (needFonts && fontsUrl && !fontCss)
    warnings.push(
      req.format === 'png'
        ? "Fonts couldn't be downloaded, so images use fallback fonts."
        : "Fonts couldn't be embedded, so the HTML loads them from Google Fonts.",
    )

  if (req.format === 'react') {
    for (const job of jobs)
      if (job.script)
        warnings.push(
          `${job.screen.name} is a prototype: React export has its markup only. Export it as HTML to keep the interaction.`,
        )
    const extra: Record<string, Uint8Array> = {}
    if (req.react?.includePreviews) {
      const previewFonts = fontsUrl ? await deps.embedFonts(fontsUrl) : null
      for (const [i, job] of jobs.entries()) {
        check(req.signal)
        progress(i, `Rendering ${job.screen.name}`)
        try {
          extra[`previews/${job.slug}.png`] = await withRender(job, (r) =>
            deps.toPng(r, { scale: 1, fontCss: previewFonts, signal: req.signal }),
          )
        } catch {
          warnings.push(`Couldn't make a preview image of ${job.screen.name}.`)
        }
      }
    }
    progress(total, 'Packaging')
    const files = buildViteStarter({
      projectName: req.project.name || 'Variant export',
      tokens,
      includeDesignTokens: req.react?.includeDesignTokens,
      fileBase: req.fileNaming ? fileBaseFor(req.fileNaming) : undefined,
      screens: jobs.map((j) => ({ id: j.screen.id, name: j.screen.name, html: j.html })),
      extra,
    })
    return {
      fileName: `${base}-react.zip`,
      mime: 'application/zip',
      data: await buildZip(files, { root: base }),
      warnings,
    }
  }

  if (req.format === 'figma') {
    const capture = deps.capture ?? captureForFigma
    const figmaTokens = tokensForFigma(tokens)
    const screens: FScreen[] = []
    for (const [i, job] of jobs.entries()) {
      check(req.signal)
      progress(i, `Reading ${job.screen.name}`)
      try {
        screens.push(
          await withRender(job, (r) =>
            capture(r, {
              name: job.screen.name,
              canvasX: job.screen.frame.x,
              canvasY: job.screen.frame.y,
              tokens: figmaTokens,
              signal: req.signal,
            }),
          ),
        )
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw e
        warnings.push(`Couldn't read ${job.screen.name} for Figma.`)
      }
    }
    if (screens.length === 0) throw new Error("Couldn't read any screens for Figma.")
    progress(total, 'Packaging')
    const file: FigmaExport = {
      format: FIGMA_EXPORT_FORMAT,
      version: FIGMA_EXPORT_VERSION,
      projectName: req.project.name,
      exportedAt: new Date().toISOString(),
      tokens: figmaTokens,
      screens,
    }
    return {
      fileName: `${base}.figma.json`,
      mime: 'application/json',
      data: new TextEncoder().encode(JSON.stringify(file)),
      warnings,
    }
  }

  if (req.format === 'html') {
    const docs: { job: Job; text: string }[] = []
    for (const [i, job] of jobs.entries()) {
      check(req.signal)
      progress(i, `Rendering ${job.screen.name}`)
      let css: string | undefined
      try {
        css = await withRender(job, async (r) => r.css)
      } catch {
        warnings.push(
          `${job.screen.name} couldn't be compiled, so its file loads Tailwind from a CDN.`,
        )
      }
      docs.push({
        job,
        text: screenHtmlDocument({
          title: `${job.screen.name} · ${req.project.name}`,
          html: job.html,
          tokens,
          css,
          fontCss: fontCss ?? undefined,
          dark: req.dark,
          script: job.script,
        }),
      })
    }
    progress(total, 'Packaging')
    const enc = new TextEncoder()
    if (docs.length === 1) {
      return {
        fileName: `${docs[0]!.job.slug}.html`,
        mime: 'text/html',
        data: enc.encode(docs[0]!.text),
        warnings,
      }
    }
    const files: Record<string, string> = {
      'index.html': htmlIndexDocument(
        req.project.name,
        docs.map((d) => ({ title: d.job.screen.name, file: `${d.job.slug}.html` })),
      ),
    }
    for (const d of docs) files[`${d.job.slug}.html`] = d.text
    return {
      fileName: `${base}-html.zip`,
      mime: 'application/zip',
      data: await buildZip(files, { root: base }),
      warnings,
    }
  }

  // PNG
  const images: { job: Job; data: Uint8Array }[] = []
  for (const [i, job] of jobs.entries()) {
    check(req.signal)
    progress(i, `Rendering ${job.screen.name}`)
    try {
      images.push({
        job,
        data: await withRender(job, (r) =>
          deps.toPng(r, {
            scale: req.png?.scale ?? 2,
            fullPage: req.png?.fullPage ?? true,
            viewportHeight: job.screen.frame.height,
            fontCss,
            signal: req.signal,
          }),
        ),
      })
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e
      warnings.push(`Couldn't make an image of ${job.screen.name}.`)
    }
  }
  progress(total, 'Packaging')
  if (images.length === 0) throw new Error("Couldn't make any images. Try HTML export instead.")
  if (images.length === 1)
    return {
      fileName: `${images[0]!.job.slug}.png`,
      mime: 'image/png',
      data: images[0]!.data,
      warnings,
    }
  const files: Record<string, Uint8Array> = {}
  for (const im of images) files[`${im.job.slug}.png`] = im.data
  return {
    fileName: `${base}-png.zip`,
    mime: 'application/zip',
    data: await buildZip(files, { root: base }),
    warnings,
  }
}

/**
 * A small PNG data URL of a screen's top (its viewport) for the project home
 * grid (`Project.thumbnail`). Returns null if it can't be rendered.
 */
export async function renderScreenThumbnail(
  project: Project,
  screenId?: ScreenId,
  width = 480,
  deps: ExportDeps = defaultDeps,
): Promise<string | null> {
  const screen = screenId
    ? project.screens.find((s) => s.id === screenId)
    : project.screens.find((s) => currentVariant(s)?.status === 'ready')
  const v = currentVariant(screen)
  if (!screen || !v?.html) return null
  try {
    const r = await deps.render({
      html: v.html,
      tokens: project.designSystem.tokens,
      width: screen.frame.width,
      height: screen.frame.height,
    })
    try {
      const png = await deps.toPng(r, {
        scale: width / screen.frame.width,
        fullPage: false,
        viewportHeight: screen.frame.height,
      })
      return `data:image/png;base64,${bytesToBase64(png)}`
    } finally {
      r.dispose()
    }
  } catch {
    return null
  }
}
