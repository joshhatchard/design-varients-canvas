import type { NetFetchResult } from '@shared/bridge'

/**
 * Fetches a public web page or stylesheet as text for the design-system
 * importer. Runs in the main process, so there is no CORS, but it only reaches
 * public http(s) hosts (no localhost, private or link-local addresses), sends
 * no cookies, and stops after a time and size limit.
 */

const TIMEOUT_MS = 15_000
const MAX_BYTES = 2_000_000
const MAX_REDIRECTS = 5

export function isPublicHttpUrl(input: string): boolean {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
  if (url.username || url.password) return false
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local'))
    return false
  if (host.endsWith('.internal') || (!host.includes('.') && !host.includes(':'))) return false
  // IPv4 literals in private, loopback, link-local or unspecified ranges.
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254)) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && b === 168) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    if (a >= 224) return false
  }
  // IPv6 loopback, unique-local and link-local.
  if (
    host.includes(':') &&
    (host === '::1' || host === '::' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host))
  )
    return false
  return true
}

async function readLimited(res: Response): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, MAX_BYTES)
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    total += value.byteLength
  }
  void reader.cancel().catch(() => {})
  const buf = new Uint8Array(Math.min(total, MAX_BYTES))
  let offset = 0
  for (const c of chunks) {
    const part = c.subarray(0, Math.max(0, buf.byteLength - offset))
    buf.set(part, offset)
    offset += part.byteLength
    if (offset >= buf.byteLength) break
  }
  return new TextDecoder().decode(buf)
}

export async function fetchPublicText(
  input: string,
  fetchImpl: typeof fetch = fetch,
): Promise<NetFetchResult> {
  let url = input
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS)
  try {
    // Follow redirects by hand so every hop is checked.
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isPublicHttpUrl(url)) throw new Error('Only public http(s) addresses can be fetched')
      const res = await fetchImpl(url, {
        redirect: 'manual',
        credentials: 'omit',
        signal: ac.signal,
        headers: { accept: 'text/html,text/css,*/*;q=0.5', 'user-agent': 'Mozilla/5.0 Variant' },
      })
      const location = res.headers.get('location')
      if (res.status >= 300 && res.status < 400 && location) {
        url = new URL(location, url).toString()
        continue
      }
      const type = res.headers.get('content-type') ?? ''
      if (type && !/text\/|css|html|xml|json/i.test(type))
        return { ok: false, status: 415, url, text: '' }
      return { ok: res.ok, status: res.status, url, text: res.ok ? await readLimited(res) : '' }
    }
    throw new Error('Too many redirects')
  } finally {
    clearTimeout(timer)
  }
}
