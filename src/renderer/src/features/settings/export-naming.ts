import type { ExportSettings } from '@shared/types'

/** "Landing page" -> "LandingPage" / "landing-page". */
export function exportFileName(
  screenName: string,
  naming: ExportSettings['fileNaming'] = 'pascal',
  format: ExportSettings['format'] = 'react-tailwind',
): string {
  const words = screenName
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const safe = words.length ? words : ['Screen']
  const base =
    naming === 'kebab'
      ? safe.map((w) => w.toLowerCase()).join('-')
      : safe.map((w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase()).join('')
  return `${base}.${format === 'html' ? 'html' : 'tsx'}`
}
