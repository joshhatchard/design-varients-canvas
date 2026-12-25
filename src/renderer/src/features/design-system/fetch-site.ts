import type { DvBridge } from '@shared/bridge'
import { extractStylesheetUrls, type SiteSource } from '@shared/design-system/site-import'
import { getBridge } from '../../platform'

/**
 * Fetches a page and up to a few of its stylesheets for the site importer.
 * Desktop uses the bridge's `net.fetchText` (main process, no CORS); the web
 * build falls back to `fetch`, which only works for sites that allow CORS, so
 * the import panel also accepts pasted page source.
 */

const MAX_STYLESHEETS = 6
const MAX_BYTES = 1_500_000

type NetBridge = DvBridge & {
  net?: {
    fetchText(url: string): Promise<{ ok: boolean; status: number; text: string; url: string }>
  }
}

export class SiteFetchError extends Error {}

export function normalizeUrl(input: string): string {
  const raw = input.trim()
  if (!raw) throw new SiteFetchError('Enter a website address')
  const url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`)
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new SiteFetchError('Only http and https addresses can be imported')
  return url.toString()
}

async function getText(url: string): Promise<{ text: string; url: string }> {
  const bridge = getBridge() as NetBridge
  if (bridge.net?.fetchText) {
    const r = await bridge.net.fetchText(url)
    if (!r.ok) throw new SiteFetchError(`The site answered ${r.status}`)
    return { text: r.text.slice(0, MAX_BYTES), url: r.url || url }
  }
  let res: Response
  try {
    res = await fetch(url, { credentials: 'omit', redirect: 'follow' })
  } catch {
    throw new SiteFetchError(
      "This site can't be read from the browser version. Paste its page source below, or use the desktop app.",
    )
  }
  if (!res.ok) throw new SiteFetchError(`The site answered ${res.status}`)
  return { text: (await res.text()).slice(0, MAX_BYTES), url: res.url || url }
}

export async function fetchSite(input: string): Promise<SiteSource> {
  const url = normalizeUrl(input)
  const page = await getText(url)
  const sheets = extractStylesheetUrls(page.text, page.url).slice(0, MAX_STYLESHEETS)
  const css = (
    await Promise.all(
      sheets.map((s) =>
        getText(s).then(
          (r) => r.text,
          () => '',
        ),
      ),
    )
  ).filter(Boolean)
  return { url: page.url, html: page.text, css }
}
