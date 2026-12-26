import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from '../design-system/defaults'
import { htmlIndexDocument, screenHtmlDocument, TAILWIND_BROWSER_CDN } from './html'
import { fileSafeName, uniqueScreenNames } from './names'
import { cleanScreenHtml } from './sanitize'
import { buildViteStarter } from './vite-starter'
import { buildZip } from './zip'

const html =
  '<main data-dv-id="el_aaaaaa" class="bg-background p-8"><h1 data-dv-id="el_bbbbbb" class="text-primary">Hi {there}</h1><button onclick="steal()">Go</button><script>alert(1)</script><a href="javascript:alert(1)">x</a></main>'

describe('names', () => {
  it('makes safe file names', () => {
    expect(fileSafeName('My App!')).toBe('my-app')
    expect(fileSafeName('Café Menü')).toBe('cafe-menu')
    expect(fileSafeName('???')).toBe('design')
  })
  it('dedupes screen names and avoids App', () => {
    const n = uniqueScreenNames([
      { id: 'a', name: 'Home' },
      { id: 'b', name: 'Home' },
      { id: 'c', name: 'app' },
    ])
    expect(n.get('a')).toEqual({ slug: 'home', component: 'Home' })
    expect(n.get('b')).toEqual({ slug: 'home-2', component: 'Home2' })
    expect(n.get('c')!.component).toBe('App2')
  })
})

describe('cleanScreenHtml', () => {
  it('removes scripts, handlers, script urls and editor ids', () => {
    const out = cleanScreenHtml(html)
    expect(out).not.toMatch(/script|onclick|javascript:|data-dv-id/i)
    expect(out).toContain('Hi {there}')
  })
  it('can keep ids', () => {
    expect(cleanScreenHtml(html, { stripIds: false })).toContain('data-dv-id="el_aaaaaa"')
  })
})

describe('screenHtmlDocument', () => {
  it('embeds compiled css and fonts when given', () => {
    const doc = screenHtmlDocument({
      title: 'Home <1>',
      html,
      tokens: DEFAULT_TOKENS,
      css: '.p-8{padding:2rem}',
      fontCss: '@font-face{font-family:Inter}',
    })
    expect(doc).toContain('<title>Home &lt;1&gt;</title>')
    expect(doc).toContain('.p-8{padding:2rem}')
    expect(doc).toContain('@font-face{font-family:Inter}')
    expect(doc).not.toContain(TAILWIND_BROWSER_CDN)
    expect(doc).not.toContain('fonts.googleapis.com')
    expect(doc).not.toMatch(/<script|onclick/)
  })
  it('plays a microflow: its script at the end of the body, ids kept', () => {
    const doc = screenHtmlDocument({
      title: 'Carousel',
      html,
      tokens: DEFAULT_TOKENS,
      css: '.p-8{padding:2rem}',
      script: 'document.body.dataset.ready = "1" // </script> stays inside',
    })
    expect(doc).toContain('.p-8{padding:2rem}')
    // Classes the script switches on still get styles.
    expect(doc).toContain(TAILWIND_BROWSER_CDN)
    expect(doc).toContain('data-dv-id="el_aaaaaa"')
    const body = doc.slice(doc.indexOf('<body>'))
    const scripts = [...body.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!)
    expect(scripts).toHaveLength(1)
    expect(scripts[0]).toContain('document.body.dataset.ready = "1"')
    expect(body.lastIndexOf('<script>')).toBeGreaterThan(body.indexOf('</main>'))
    // The screen html itself is still cleaned.
    expect(doc).not.toMatch(/onclick|alert\(1\)/)
  })
  it('falls back to the Tailwind CDN and Google Fonts', () => {
    const doc = screenHtmlDocument({ title: 'x', html, tokens: DEFAULT_TOKENS, dark: true })
    expect(doc).toContain(TAILWIND_BROWSER_CDN)
    expect(doc).toContain('type="text/tailwindcss"')
    expect(doc).toContain('--color-primary')
    expect(doc).toContain('fonts.googleapis.com')
    expect(doc).toContain('<html lang="en" class="dark">')
  })
  it('lists screens on an index page', () => {
    const idx = htmlIndexDocument('Acme', [{ title: 'Pricing & plans', file: 'pricing.html' }])
    expect(idx).toContain('href="pricing.html"')
    expect(idx).toContain('Pricing &amp; plans')
  })
})

describe('buildViteStarter', () => {
  const files = buildViteStarter({
    projectName: 'Acme App',
    tokens: DEFAULT_TOKENS,
    screens: [
      { id: 'a', name: 'Home', html },
      { id: 'b', name: 'Pricing page', html },
    ],
  })
  it('has a runnable project skeleton', () => {
    const pkg = JSON.parse(files['package.json'] as string)
    expect(pkg.name).toBe('acme-app')
    expect(pkg.scripts.dev).toBe('vite')
    expect(pkg.devDependencies['@tailwindcss/vite']).toBeTruthy()
    expect(files['vite.config.ts']).toContain('tailwindcss()')
    expect(files['src/main.tsx']).toContain("import './index.css'")
    expect(files['src/index.css']).toContain("@import 'tailwindcss'")
    expect(files['src/index.css']).toContain('--color-primary: #4f46e5')
    expect(JSON.parse(files['design-tokens.json'] as string).colors.primary).toBe('#4f46e5')
  })
  it('makes one component per screen and routes to each', () => {
    expect(files['src/screens/Home.tsx']).toContain('export default function Home()')
    expect(files['src/screens/PricingPage.tsx']).toContain("Hi {'{'}there{'}'}")
    expect(files['src/screens/Home.tsx']).not.toMatch(/onclick|<script/i)
    const app = files['src/App.tsx'] as string
    expect(app).toContain("import PricingPage from './screens/PricingPage'")
    expect(app).toContain('path: "pricing-page"')
    expect(files['README.md']).toContain('#/pricing-page')
  })
  it('follows the file naming setting and keeps URLs kebab-case', () => {
    const kebab = buildViteStarter({
      projectName: 'x',
      tokens: DEFAULT_TOKENS,
      screens: [
        { id: 'a', name: 'Pricing page', html },
        { id: 'b', name: 'Pricing page', html },
      ],
      fileBase: (n) => fileSafeName(n),
    })
    expect(kebab['src/screens/pricing-page.tsx']).toContain('function PricingPage()')
    expect(kebab['src/screens/pricing-page-2.tsx']).toContain('function PricingPage2()')
    expect(kebab['src/App.tsx']).toContain("import PricingPage2 from './screens/pricing-page-2'")
    expect(kebab['src/App.tsx']).toContain('path: "pricing-page-2"')
  })
  it('can leave the design tokens out', () => {
    const bare = buildViteStarter({
      projectName: 'x',
      tokens: DEFAULT_TOKENS,
      screens: [{ id: 'a', name: 'Home', html }],
      includeDesignTokens: false,
    })
    expect(bare['design-tokens.json']).toBeUndefined()
    expect(bare['src/index.css']).toContain("@import 'tailwindcss'")
    expect(bare['src/index.css']).not.toContain('--color-primary')
    expect(bare['README.md']).toContain('left out of this export')
  })
  it('handles a project with no screens', () => {
    const empty = buildViteStarter({ projectName: 'x', tokens: DEFAULT_TOKENS, screens: [] })
    expect(empty['src/App.tsx']).toContain('No screens were exported')
  })
})

describe('buildZip', () => {
  it('zips under a root folder', async () => {
    const data = await buildZip(
      { 'a.txt': 'hi', 'b/c.bin': new Uint8Array([1, 2]) },
      { root: 'proj' },
    )
    const zip = await JSZip.loadAsync(data)
    expect(await zip.file('proj/a.txt')!.async('string')).toBe('hi')
    expect(zip.file('proj/b/c.bin')).toBeTruthy()
  })
  it('refuses paths that climb out', async () => {
    await expect(buildZip({ '../x': 'no' })).rejects.toThrow(/Bad path/)
  })
})
