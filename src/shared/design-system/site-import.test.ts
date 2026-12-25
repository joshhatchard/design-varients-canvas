import { describe, expect, it } from 'vitest'
import { contrastRatio } from './color'
import { extractStylesheetUrls, importFromSite } from './site-import'

const html = `<!doctype html><html><head>
<meta name="theme-color" content="#0f766e">
<link rel="stylesheet" href="/assets/app.css">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;700&family=Fraunces:wght@600&display=swap" rel="stylesheet">
<style>
  :root { --brand: #0f766e; --radius: 12px; }
  body { background: #fdfcf9; color: #1c1917; font-family: Manrope, system-ui, sans-serif; }
  h1, h2 { font-family: "Fraunces", serif; }
  .btn { background-color: var(--brand); color: white; border-radius: var(--radius); box-shadow: 0 1px 2px rgba(0,0,0,.08); }
  .card { background: #f5f1ea; border: 1px solid #e7e0d5; border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,.08); }
  .pill { border-radius: 9999px; background: #f97316; }
  .tag { color: #f97316; border-radius: 8px; }
  .hero { box-shadow: 0 30px 60px rgba(0,0,0,.15); border-radius: 16px; }
</style></head><body><h1>Hello</h1></body></html>`

describe('importFromSite', () => {
  it('finds stylesheet links (not Google Fonts)', () => {
    expect(extractStylesheetUrls(html, 'https://example.com/page')).toEqual([
      'https://example.com/assets/app.css',
    ])
  })

  it('maps a site onto token roles', () => {
    const { tokens, report } = importFromSite({ html, url: 'https://example.com' })
    expect(tokens.colors.background).toBe('#fdfcf9')
    expect(tokens.colors.foreground).toBe('#1c1917')
    expect(tokens.colors.primary).toBe('#0f766e')
    expect(tokens.colors.accent).toBe('#f97316')
    expect(tokens.colors.surface).toBe('#f5f1ea')
    expect(tokens.colors.border).toBe('#e7e0d5')
    expect(tokens.typography.fonts.sans).toMatchObject({ family: 'Manrope', googleFont: 'Manrope' })
    expect(tokens.typography.fonts.display.family).toBe('Fraunces')
    expect(tokens.radius.md).toBe('12px')
    expect(tokens.shadows.lg).toContain('60px')
    expect(report.roles.primary).toBe('CSS variable')
    expect(
      contrastRatio(tokens.colors['primary-foreground'], tokens.colors.primary),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it('reads shadcn-style hsl channel variables and linked css', () => {
    const css = `:root{--background: 0 0% 100%; --foreground: 222 47% 11%; --primary: 262 83% 58%;}`
    const { tokens } = importFromSite({ html: '<html></html>', css: [css] })
    expect(tokens.colors.background).toBe('#ffffff')
    expect(tokens.colors.primary).toBe('#7c3bed')
  })

  it('survives a page with no css', () => {
    const { tokens, report } = importFromSite({ html: '<p>hi</p>' })
    expect(tokens.colors.background).toBe('#ffffff')
    expect(report.notes.length).toBeGreaterThan(0)
  })
})
