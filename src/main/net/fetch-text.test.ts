import { describe, expect, it, vi } from 'vitest'
import { fetchPublicText, isPublicHttpUrl } from './fetch-text'

describe('fetchPublicText', () => {
  it('only allows public http(s) hosts', () => {
    expect(isPublicHttpUrl('https://stripe.com')).toBe(true)
    expect(isPublicHttpUrl('http://example.org/a.css')).toBe(true)
    for (const bad of [
      'file:///etc/passwd',
      'ftp://example.com',
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://10.0.0.5',
      'http://192.168.1.1',
      'http://172.20.0.1',
      'http://169.254.169.254/latest',
      'http://[::1]/',
      'http://intranet/',
      'https://user:pw@example.com',
    ])
      expect(isPublicHttpUrl(bad), bad).toBe(false)
  })

  it('fetches text and follows safe redirects', async () => {
    const f = vi.fn(async (url: string | URL | Request) => {
      if (String(url) === 'https://a.com/')
        return new Response(null, { status: 301, headers: { location: 'https://www.a.com/' } })
      return new Response('<html>ok</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    }) as unknown as typeof fetch
    const r = await fetchPublicText('https://a.com/', f)
    expect(r).toEqual({ ok: true, status: 200, url: 'https://www.a.com/', text: '<html>ok</html>' })
  })

  it('refuses redirects into private networks and non-text bodies', async () => {
    const redirect = vi.fn(
      async () =>
        new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } }),
    ) as unknown as typeof fetch
    await expect(fetchPublicText('https://a.com/', redirect)).rejects.toThrow(/public/)
    const image = vi.fn(
      async () => new Response('x', { status: 200, headers: { 'content-type': 'image/png' } }),
    ) as unknown as typeof fetch
    expect((await fetchPublicText('https://a.com/x.png', image)).ok).toBe(false)
  })
})
