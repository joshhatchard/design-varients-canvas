import { googleFontsUrl, tokensToThemeCss } from '../design-system/css'
import type { DesignTokens } from '../types/design-system'
import { cleanScreenHtml, escapeHtml } from './sanitize'
import { inlineScriptText, normalizePrototypeScript } from '../microflows/prototype'

/** Tailwind's browser build, used only when compiled CSS isn't available. */
export const TAILWIND_BROWSER_CDN = 'https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4'

export interface ScreenHtmlOptions {
  title: string
  /** The screen body as stored on the variant. */
  html: string
  tokens: DesignTokens
  /**
   * Compiled CSS for exactly the classes the screen uses (see
   * features/export/render.ts). With it the file is plain HTML + CSS and works
   * offline; without it the file loads Tailwind's browser build from a CDN.
   */
  css?: string
  /** @font-face rules with fonts inlined as data URLs. Without it fonts load from Google Fonts. */
  fontCss?: string
  /** Render in the design system's dark colours. */
  dark?: boolean
  /**
   * A microflow's prototype script. It goes in a <script> at the end of the
   * body so the file plays like the canvas does; ids stay in the markup (the
   * script may target them), and Tailwind's browser build is added next to the
   * compiled CSS so classes the script switches on still get styles.
   */
  script?: string
}

/** One self-contained HTML file for a screen. */
export function screenHtmlDocument(o: ScreenHtmlOptions): string {
  const fontsUrl = googleFontsUrl(o.tokens)
  const head: string[] = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(o.title)}</title>`,
    '<meta name="generator" content="Variant">',
  ]
  if (o.fontCss) head.push(`<style>${o.fontCss}</style>`)
  else if (fontsUrl) {
    head.push('<link rel="preconnect" href="https://fonts.googleapis.com">')
    head.push('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>')
    head.push(`<link rel="stylesheet" href="${escapeHtml(fontsUrl)}">`)
  }
  const script = normalizePrototypeScript(o.script)
  if (o.css) head.push(`<style>${o.css.replace(/<\/style/gi, '<\\/style')}</style>`)
  if (!o.css || script) {
    head.push(`<script src="${TAILWIND_BROWSER_CDN}"></script>`)
    head.push(
      `<style type="text/tailwindcss">${tokensToThemeCss(o.tokens).replace(/<\/style/gi, '<\\/style')}</style>`,
    )
  }
  const body = cleanScreenHtml(o.html, script ? { stripIds: false } : {})
  const tail = script
    ? `\n<script>\n${inlineScriptText(`document.addEventListener('DOMContentLoaded', function () {\n${script}\n})`)}\n</script>`
    : ''
  return `<!doctype html>
<html lang="en"${o.dark ? ' class="dark"' : ''}>
<head>
${head.join('\n')}
</head>
<body>
${body}${tail}
</body>
</html>
`
}

/** An index page linking every exported screen (for multi-screen HTML exports). */
export function htmlIndexDocument(
  projectName: string,
  screens: { title: string; file: string; thumbnail?: string }[],
): string {
  const items = screens
    .map(
      (s) =>
        `<li><a href="${escapeHtml(encodeURI(s.file))}">${
          s.thumbnail ? `<img src="${escapeHtml(s.thumbnail)}" alt="">` : ''
        }<span>${escapeHtml(s.title)}</span></a></li>`,
    )
    .join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(projectName)}</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; margin: 0; padding: 40px; background: #f5f5f5; color: #111; }
  h1 { font-size: 22px; margin: 0 0 24px; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
  a { display: block; background: #fff; border: 1px solid #e5e5e5; border-radius: 10px; overflow: hidden; color: inherit; text-decoration: none; }
  a:hover { border-color: #0d99ff; }
  img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; object-position: top; border-bottom: 1px solid #e5e5e5; }
  span { display: block; padding: 10px 12px; font-weight: 500; }
</style>
</head>
<body>
<h1>${escapeHtml(projectName)}</h1>
<ul>
${items}
</ul>
</body>
</html>
`
}
