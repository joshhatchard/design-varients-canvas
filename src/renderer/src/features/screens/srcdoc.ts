import tailwindBrowser from '@tailwindcss/browser?raw'
import { googleFontsUrl, tokensToThemeCss } from '@shared/design-system/css'
import { toRenderableHtml } from '@shared/html/partial'
import type { DesignTokens } from '@shared/types'
import { frameRuntime, type FrameRuntimeConfig } from './frame-runtime'
import { morphChildren } from './morph'

/**
 * Builds the srcdoc for a screen iframe: Tailwind's browser build (inlined so it
 * works offline and under file://), the design-system @theme, Google Fonts, the
 * screen HTML (sanitised; may be half-finished while streaming), and the frame
 * runtime (frame-runtime.ts) implementing protocol.ts.
 *
 * Live updates (html, theme) go over postMessage so the iframe isn't reloaded.
 */
export function buildSrcDoc(args: {
  frameId: string
  html: string
  tokens: DesignTokens
  interactive: boolean
  viewportHeight?: number | null
}): string {
  const fonts = googleFontsUrl(args.tokens)
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${fonts ? `<link id="dv-fonts" rel="stylesheet" href="${escapeAttr(fonts)}">` : '<link id="dv-fonts" rel="stylesheet">'}
<script>${inlineScript(tailwindBrowser)}</script>
<style type="text/tailwindcss" id="dv-theme">${tokensToThemeCss(args.tokens).replace(/<\/style/gi, '<\\/style')}</style>
<style>
  #dv-root { display: flow-root; }
  [data-dv-id] { scroll-margin: 24px; }
  html.dv-select, html.dv-select * { cursor: default !important; user-select: none; -webkit-user-select: none; }
  html.dv-select [contenteditable], html.dv-select [contenteditable] * { cursor: text !important; user-select: text; -webkit-user-select: text; }
  [contenteditable]:focus { outline: none; }
</style>
</head><body>
<div id="dv-root">${toRenderableHtml(args.html)}</div>
<script>${runtimeScript(args.frameId, args.interactive, args.viewportHeight)}</script>
</body></html>`
}

/** The frame runtime plus the morph helper, as an inline script. */
export function runtimeScript(
  frameId: string,
  interactive: boolean,
  viewportHeight?: number | null,
): string {
  const config: FrameRuntimeConfig = {
    frameId,
    interactive,
    viewportHeight: viewportHeight ?? null,
  }
  return inlineScript(
    `(${frameRuntime.toString()})(${JSON.stringify(config)}, ${morphChildren.toString()});`,
  )
}

function inlineScript(js: string): string {
  return js.replace(/<\/script/gi, '<\\/script')
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}
