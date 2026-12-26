import JSZip from 'jszip'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DvBridge } from '@shared/bridge'
import type { Project } from '@shared/types'
import { setBridge } from '../../platform'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { ExportDialog } from './ExportDialog'
import { embedGoogleFonts, mergeSameFileFaces, splitFontFaces, type Fetcher } from './fonts'
import type { RenderedScreen } from './render'
import { runExport, type ExportDeps } from './run-export'

function makeProject(): Project {
  const st = useProject.getState()
  st.newProject('Acme')
  const a = st.addScreen({ name: 'Home' })
  const b = st.addScreen({ name: 'Pricing' })
  st.addScreen({ name: 'Empty' })
  st.commitVariant(a, {
    label: 'A',
    html: '<main class="p-8">Home</main>',
    source: { kind: 'manual' },
  })
  st.commitVariant(b, {
    label: 'B',
    html: '<main class="p-4">Pricing</main>',
    source: { kind: 'manual' },
  })
  return useProject.getState().project!
}

function fakeDeps(over: Partial<ExportDeps> = {}): ExportDeps & { rendered: string[] } {
  const rendered: string[] = []
  return {
    rendered,
    render: async (o) => {
      rendered.push(o.html)
      return {
        doc: document,
        css: `/*compiled*/.p-8{padding:2rem}`,
        width: o.width,
        contentHeight: o.height,
        dispose: () => {},
      } satisfies RenderedScreen
    },
    toPng: async () => new Uint8Array([137, 80, 78, 71]),
    embedFonts: async () => '@font-face{font-family:Inter;src:url(data:font/woff2;base64,AA)}',
    ...over,
  }
}

beforeEach(() => useProject.getState().close())

describe('fonts', () => {
  const css = `/* cyrillic */
@font-face { font-family: 'Inter'; font-style: normal; font-weight: 400; src: url(https://g.test/cyr.woff2) format('woff2'); unicode-range: U+0400; }
/* latin */
@font-face { font-family: 'Inter'; font-style: normal; font-weight: 400; src: url(https://g.test/lat.woff2) format('woff2'); unicode-range: U+0000; }
/* latin */
@font-face { font-family: 'Inter'; font-style: normal; font-weight: 700; src: url(https://g.test/lat.woff2) format('woff2'); unicode-range: U+0000; }`

  it('splits faces with their subset', () => {
    expect(splitFontFaces(css).map((f) => f.subset)).toEqual(['cyrillic', 'latin', 'latin'])
  })

  it('merges weights that share one variable file', () => {
    const merged = mergeSameFileFaces(splitFontFaces(css).map((f) => f.block))
    expect(merged).toHaveLength(2)
    expect(merged[1]).toContain('font-weight: 400 700;')
  })

  it('inlines only the wanted subsets, fetching each file once', async () => {
    const calls: string[] = []
    const fetcher: Fetcher = async (url) => {
      calls.push(url)
      return {
        ok: true,
        text: async () => css,
        arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
      }
    }
    const out = await embedGoogleFonts('https://fonts.test/css', { fetcher })
    expect(out).toContain('data:font/woff2;base64,AQID')
    expect(out).not.toContain('cyr.woff2')
    expect(calls.filter((c) => c.endsWith('lat.woff2'))).toHaveLength(1)
  })

  it('returns null when offline', async () => {
    const fetcher: Fetcher = async () => {
      throw new Error('offline')
    }
    expect(await embedGoogleFonts('https://fonts.test/css', { fetcher })).toBeNull()
  })
})

describe('runExport', () => {
  it('exports a single screen as one self-contained HTML file', async () => {
    const p = makeProject()
    const deps = fakeDeps()
    const res = await runExport({ project: p, screenIds: [p.screens[0]!.id], format: 'html' }, deps)
    expect(res.fileName).toBe('home.html')
    const text = new TextDecoder().decode(res.data)
    expect(text).toContain('/*compiled*/')
    expect(text).toContain('@font-face{font-family:Inter')
    expect(res.warnings).toEqual([])
  })

  it('exports a microflow as a file that plays (its script included)', async () => {
    makeProject()
    const st = useProject.getState()
    const id = st.addScreen({
      name: 'Carousel',
      kind: 'microflow',
      device: 'custom',
      size: { width: 480, height: 360 },
      html: '<main data-dv-id="el_root01" data-part="root">Slides</main>',
      script: 'document.querySelector(\'[data-part="root"]\').dataset.on = "1"',
    })
    const p = useProject.getState().project!
    const res = await runExport({ project: p, screenIds: [id], format: 'html' }, fakeDeps())
    const text = new TextDecoder().decode(res.data)
    expect(text).toContain('dataset.on = "1"')
    expect(text).toContain('data-dv-id="el_root01"')
    const react = await runExport({ project: p, screenIds: [id], format: 'react' }, fakeDeps())
    expect(react.warnings.join(' ')).toMatch(/Carousel is a prototype/)
  })

  it('zips several screens with an index and skips unfinished ones', async () => {
    const p = makeProject()
    const progress: string[] = []
    const res = await runExport(
      { project: p, format: 'html', onProgress: (_d, _t, l) => progress.push(l) },
      fakeDeps(),
    )
    expect(res.fileName).toBe('acme-html.zip')
    const zip = await JSZip.loadAsync(res.data)
    expect(Object.keys(zip.files).sort()).toEqual(
      ['acme/', 'acme/home.html', 'acme/index.html', 'acme/pricing.html'].sort(),
    )
    expect(res.warnings[0]).toMatch(/Empty has no finished design/)
    expect(progress).toContain('Rendering Pricing')
  })

  it('falls back to the CDN when a screen fails to compile', async () => {
    const p = makeProject()
    const res = await runExport(
      { project: p, screenIds: [p.screens[0]!.id], format: 'html' },
      fakeDeps({ render: async () => Promise.reject(new Error('timeout')) }),
    )
    expect(new TextDecoder().decode(res.data)).toContain('cdn.jsdelivr.net')
    expect(res.warnings[0]).toMatch(/couldn't be compiled/)
  })

  it('names files by the naming setting', async () => {
    const p = makeProject()
    const res = await runExport(
      { project: p, screenIds: [p.screens[1]!.id], format: 'html', fileNaming: 'pascal' },
      fakeDeps(),
    )
    expect(res.fileName).toBe('Pricing.html')
    const react = await runExport({ project: p, format: 'react', fileNaming: 'kebab' }, fakeDeps())
    expect((await JSZip.loadAsync(react.data)).file('acme/src/screens/home.tsx')).toBeTruthy()
  })

  it('exports PNGs', async () => {
    const p = makeProject()
    const one = await runExport(
      { project: p, screenIds: [p.screens[1]!.id], format: 'png' },
      fakeDeps(),
    )
    expect(one).toMatchObject({ fileName: 'pricing.png', mime: 'image/png' })
    const all = await runExport({ project: p, format: 'png' }, fakeDeps())
    expect(all.fileName).toBe('acme-png.zip')
  })

  it('builds the React starter without rendering unless previews are asked for', async () => {
    const p = makeProject()
    const deps = fakeDeps()
    const res = await runExport({ project: p, format: 'react' }, deps)
    expect(deps.rendered).toHaveLength(0)
    const zip = await JSZip.loadAsync(res.data)
    expect(zip.file('acme/src/screens/Home.tsx')).toBeTruthy()
    expect(zip.file('acme/package.json')).toBeTruthy()
    const withPreviews = await runExport(
      { project: p, format: 'react', react: { includePreviews: true } },
      deps,
    )
    expect((await JSZip.loadAsync(withPreviews.data)).file('acme/previews/home.png')).toBeTruthy()
  })

  it('stops when cancelled', async () => {
    const p = makeProject()
    const ac = new AbortController()
    ac.abort()
    await expect(
      runExport({ project: p, format: 'png', signal: ac.signal }, fakeDeps()),
    ).rejects.toThrow(/cancelled/)
  })

  it('explains when nothing can be exported', async () => {
    useProject.getState().newProject('Blank')
    await expect(
      runExport({ project: useProject.getState().project!, format: 'html' }, fakeDeps()),
    ).rejects.toThrow(/Nothing to export/)
  })
})

describe('ExportDialog', () => {
  const saveAs = vi.fn(async (name: string, _data: Uint8Array, _mime: string) => name)
  beforeEach(() => {
    saveAs.mockClear()
    setBridge({ files: { saveAs } } as unknown as DvBridge)
  })
  afterEach(() => {
    cleanup()
    setBridge(null)
    act(() => useUI.getState().setExportOpen(false))
  })

  it('lists screens and disables unfinished ones', () => {
    makeProject()
    act(() => useUI.getState().setExportOpen(true))
    render(<ExportDialog />)
    expect(screen.getByRole('checkbox', { name: /Home/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Pricing/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Empty/ })).toBeDisabled()
    expect(screen.getByText('Screens')).toBeInTheDocument()
  })

  it('saves a project file', async () => {
    makeProject()
    act(() => useUI.getState().setExportOpen(true))
    render(<ExportDialog />)
    fireEvent.click(screen.getByRole('radio', { name: 'Project' }))
    await act(async () => {
      fireEvent.click(screen.getByTestId('export-confirm'))
    })
    expect(saveAs).toHaveBeenCalledWith(
      'acme.variant.json',
      expect.any(Uint8Array),
      'application/json',
    )
    const text = new TextDecoder().decode(saveAs.mock.calls[0]![1])
    expect(JSON.parse(text).format).toBe('variant-project')
  })
})

describe('figma capture helpers', () => {
  it('parses computed box shadows and drops empty layers', async () => {
    const { parseBoxShadow } = await import('./figma-capture')
    const s = parseBoxShadow(
      'rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.06) 0px 1px 2px 0px, rgb(79, 70, 229) 0px 0px 0px 2px inset',
    )
    expect(s).toHaveLength(2)
    expect(s[0]).toMatchObject({ x: 0, y: 1, blur: 2, spread: 0, inset: false })
    expect(s[0]!.color.a).toBe(0.06)
    expect(s[1]).toMatchObject({ spread: 2, inset: true })
    expect(parseBoxShadow('none')).toEqual([])
  })

  it('exports a Figma file through runExport', async () => {
    const p = makeProject()
    const res = await runExport(
      { project: p, format: 'figma' },
      fakeDeps({
        capture: async (_r, o) => ({
          name: o.name,
          width: 100,
          height: 100,
          canvasX: o.canvasX ?? 0,
          canvasY: o.canvasY ?? 0,
          root: {
            type: 'frame',
            name: o.name,
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            fills: [],
            children: [],
          },
        }),
      }),
    )
    expect(res.fileName).toBe('acme.figma.json')
    const file = JSON.parse(new TextDecoder().decode(res.data))
    expect(file.format).toBe('variant-figma')
    expect(file.screens.map((s: { name: string }) => s.name)).toEqual(['Home', 'Pricing'])
    expect(file.tokens.colors.primary).toBeTruthy()
  })
})
