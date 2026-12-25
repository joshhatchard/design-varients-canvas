import tailwindBrowser from '@tailwindcss/browser?raw'
import { googleFontsUrl, tokensToThemeCss } from '@shared/design-system/css'
import type { DesignTokens } from '@shared/types'

/**
 * Builds the srcdoc for a screen iframe: Tailwind's browser build (inlined so it
 * works offline and under file://), the design-system @theme, Google Fonts, the
 * screen HTML, and a small bridge script implementing protocol.ts.
 *
 * Live updates (html, theme) go over postMessage so the iframe isn't reloaded.
 */
export function buildSrcDoc(args: {
  frameId: string
  html: string
  tokens: DesignTokens
  interactive: boolean
}): string {
  const fonts = googleFontsUrl(args.tokens)
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${fonts ? `<link id="dv-fonts" rel="stylesheet" href="${fonts}">` : '<link id="dv-fonts" rel="stylesheet">'}
<script>${tailwindBrowser.replace(/<\/script/gi, '<\\/script')}</script>
<style type="text/tailwindcss" id="dv-theme">${tokensToThemeCss(args.tokens)}</style>
<style>
  [data-dv-hl] { outline: 2px solid #0d99ff !important; outline-offset: -1px; }
  html.dv-select *, html.dv-select a, html.dv-select button { cursor: default !important; }
</style>
</head><body>
<div id="dv-root">${args.html}</div>
<script>${bridgeScript(args.frameId, args.interactive)}</script>
</body></html>`
}

function bridgeScript(frameId: string, interactive: boolean): string {
  return `(() => {
  const FRAME = ${JSON.stringify(frameId)};
  let interactive = ${interactive};
  const root = document.getElementById('dv-root');
  const post = (m) => parent.postMessage(Object.assign({ source: 'dv-frame', frameId: FRAME }, m), '*');
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; };
  const target = (e) => { const el = e.target && e.target.closest ? e.target.closest('[data-dv-id]') : null; return el; };
  const height = () => Math.max(document.documentElement.scrollHeight, root.scrollHeight);
  document.documentElement.classList.toggle('dv-select', !interactive);
  let lastHover = null;
  document.addEventListener('mousemove', (e) => {
    if (interactive) return;
    const el = target(e);
    const id = el ? el.getAttribute('data-dv-id') : null;
    if (id === lastHover) return;
    lastHover = id;
    post({ type: 'hover', elementId: id, rect: el ? rectOf(el) : null });
  });
  document.addEventListener('mouseleave', () => { lastHover = null; post({ type: 'hover', elementId: null, rect: null }); });
  document.addEventListener('click', (e) => {
    if (interactive) return;
    e.preventDefault(); e.stopPropagation();
    const el = target(e);
    post({ type: 'select', elementId: el ? el.getAttribute('data-dv-id') : null, rect: el ? rectOf(el) : null, shift: e.shiftKey });
  }, true);
  document.addEventListener('dblclick', (e) => {
    if (interactive) return;
    const el = target(e);
    if (el) post({ type: 'dblclick', elementId: el.getAttribute('data-dv-id'), rect: rectOf(el) });
  }, true);
  document.addEventListener('submit', (e) => e.preventDefault(), true);
  window.addEventListener('wheel', (e) => {
    if (interactive && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    post({ type: 'wheel', deltaX: e.deltaX, deltaY: e.deltaY, ctrlKey: e.ctrlKey, metaKey: e.metaKey, clientX: e.clientX, clientY: e.clientY });
  }, { passive: false });
  window.addEventListener('message', (e) => {
    const m = e.data; if (!m || m.target !== 'dv-frame') return;
    if (m.type === 'set-html') { root.innerHTML = m.html; requestAnimationFrame(() => post({ type: 'resize', contentHeight: height() })); }
    if (m.type === 'set-theme') { document.getElementById('dv-theme').textContent = m.css; if (m.fontsUrl) document.getElementById('dv-fonts').href = m.fontsUrl; }
    if (m.type === 'set-interactive') { interactive = m.interactive; document.documentElement.classList.toggle('dv-select', !interactive); }
    if (m.type === 'highlight') {
      document.querySelectorAll('[data-dv-hl]').forEach((n) => n.removeAttribute('data-dv-hl'));
      if (m.elementId) { const n = document.querySelector('[data-dv-id="' + m.elementId + '"]'); if (n) n.setAttribute('data-dv-hl', ''); }
    }
    if (m.type === 'request-rect') { const n = document.querySelector('[data-dv-id="' + m.elementId + '"]'); if (n) post({ type: 'select', elementId: m.elementId, rect: rectOf(n), shift: false }); }
  });
  new ResizeObserver(() => post({ type: 'resize', contentHeight: height() })).observe(document.body);
  window.addEventListener('load', () => post({ type: 'ready', contentHeight: height() }));
})();`
}
