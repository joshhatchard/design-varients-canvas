/**
 * Inlines Google Fonts as data URLs so an exported HTML file works offline and
 * a PNG (rendered through an SVG image, which can't load external files) uses
 * the design system's real fonts.
 *
 * Only the latin and latin-ext subsets are kept by default: they cover most
 * screens and keep a single-file export to a few hundred KB.
 */
export type Fetcher = (
  url: string,
) => Promise<{ ok: boolean; text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>

export interface EmbedFontsOptions {
  fetcher?: Fetcher
  /** Subset comments to keep (Google labels each @font-face block). Empty keeps all. */
  subsets?: string[]
  signal?: AbortSignal
}

const prop = (block: string, name: string) =>
  new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(block)?.[1]?.trim() ?? ''

/**
 * Google serves one variable font file for every weight of a family, but lists
 * it once per requested weight. Merges blocks that share family, style, file
 * and unicode-range into one block with a weight range, so each file is
 * inlined once.
 */
export function mergeSameFileFaces(blocks: string[]): string[] {
  const groups = new Map<string, { block: string; weights: number[] }>()
  const out: (string | { key: string })[] = []
  for (const block of blocks) {
    const key = ['font-family', 'font-style', 'src', 'unicode-range']
      .map((n) => prop(block, n))
      .join('|')
    const w = prop(block, 'font-weight')
      .split(/\s+/)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
    const g = groups.get(key)
    if (g) g.weights.push(...w)
    else {
      groups.set(key, { block, weights: w })
      out.push({ key })
    }
  }
  return out.map((o) => {
    if (typeof o === 'string') return o
    const g = groups.get(o.key)!
    if (g.weights.length < 2) return g.block
    const min = Math.min(...g.weights)
    const max = Math.max(...g.weights)
    return g.block.replace(
      /font-weight\s*:\s*[^;]+;/,
      `font-weight: ${min === max ? min : `${min} ${max}`};`,
    )
  })
}

/** Splits Google's CSS into @font-face blocks with the subset label that precedes each. */
export function splitFontFaces(css: string): { subset: string | null; block: string }[] {
  const out: { subset: string | null; block: string }[] = []
  const re = /(?:\/\*\s*([\w-]+)\s*\*\/\s*)?(@font-face\s*\{[^}]*\})/g
  for (let m = re.exec(css); m; m = re.exec(css)) out.push({ subset: m[1] ?? null, block: m[2]! })
  return out
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK)
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(bin)
}

function mimeFor(url: string): string {
  if (/\.woff2(\?|$)/.test(url)) return 'font/woff2'
  if (/\.woff(\?|$)/.test(url)) return 'font/woff'
  if (/\.ttf(\?|$)/.test(url)) return 'font/ttf'
  if (/\.otf(\?|$)/.test(url)) return 'font/otf'
  return 'application/octet-stream'
}

/**
 * Fetches a Google Fonts stylesheet and returns @font-face rules with every
 * font file inlined. Returns null if the stylesheet can't be fetched (offline);
 * a font file that fails is dropped and the browser falls back.
 */
export async function embedGoogleFonts(
  url: string,
  opts: EmbedFontsOptions = {},
): Promise<string | null> {
  const fetcher: Fetcher =
    opts.fetcher ?? ((u) => fetch(u, { signal: opts.signal, credentials: 'omit' }))
  const subsets = opts.subsets ?? ['latin', 'latin-ext']
  let css: string
  try {
    const res = await fetcher(url)
    if (!res.ok) return null
    css = await res.text()
  } catch {
    return null
  }
  const faces = mergeSameFileFaces(
    splitFontFaces(css)
      .filter((f) => subsets.length === 0 || f.subset === null || subsets.includes(f.subset))
      .map((f) => f.block),
  )
  const cache = new Map<string, Promise<string | null>>()
  const inline = (fontUrl: string) => {
    if (!cache.has(fontUrl))
      cache.set(
        fontUrl,
        (async () => {
          try {
            const res = await fetcher(fontUrl)
            if (!res.ok) return null
            const bytes = new Uint8Array(await res.arrayBuffer())
            return `data:${mimeFor(fontUrl)};base64,${bytesToBase64(bytes)}`
          } catch {
            return null
          }
        })(),
      )
    return cache.get(fontUrl)!
  }
  const blocks = await Promise.all(
    faces.map(async (block) => {
      const urls = [...block.matchAll(/url\((['"]?)(https:[^'")]+)\1\)/g)].map((m) => m[2]!)
      let out = block
      for (const u of urls) {
        const data = await inline(u)
        if (!data) return null
        out = out.split(u).join(data)
      }
      return out
    }),
  )
  return blocks.filter((b): b is string => !!b).join('\n')
}
