/**
 * Microflow prototypes: a microflow variant may carry a small vanilla-JS
 * script (`Variant.script`) next to its HTML, so it plays as a real working
 * mini prototype (hover, drag and swipe with motion, state changes).
 *
 * The HTML stays exactly as sanitised as any screen (no scripts, ids kept so
 * Edit mode works). The script is stored separately and only ever runs in the
 * dedicated prototype iframe (renderer features/screens/prototype-srcdoc.ts):
 * `sandbox="allow-scripts"` with no same-origin, and a strict CSP that blocks
 * every network request except fonts and images. It never goes through or into
 * the screen HTML.
 *
 * Everything here is plain strings so the engine, the mock provider, export,
 * persistence and tests share one definition.
 */

/** Longest script kept (characters). Prototypes are meant to be ~150 lines. */
export const MAX_PROTOTYPE_SCRIPT = 24_000

/**
 * Content-Security-Policy for the prototype iframe. Inline scripts (the
 * Tailwind browser build, the bridge and the prototype itself) and inline
 * styles run; nothing can be fetched, posted, framed or spawned. Fonts and
 * https images load so it looks like the screen it came from.
 */
export const PROTOTYPE_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com data:',
  'img-src data: blob: https:',
  'media-src data: blob:',
  "connect-src 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "base-uri 'none'",
].join('; ')

/**
 * A stored script, cleaned: strings only, trimmed, capped. Empty means none.
 * Never parses or runs it; the sandbox is the guard.
 */
export function normalizePrototypeScript(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const s = raw.replace(/\r\n?/g, '\n').trim()
  if (!s) return undefined
  return s.length > MAX_PROTOTYPE_SCRIPT ? s.slice(0, MAX_PROTOTYPE_SCRIPT) : s
}

/**
 * JS text made safe to put between `<script>` and `</script>`: a closing tag
 * or an HTML comment opener inside it can't end or confuse the element.
 */
export function inlineScriptText(js: string): string {
  return js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
}

/**
 * The prototype wrapped so a runtime error is caught and reported through
 * `report(error)` instead of stopping silently. Syntax errors can't be caught
 * here (the whole element fails to parse); a window `error` listener set up
 * before it reports those.
 */
export function wrapPrototypeScript(script: string, report: string): string {
  return `try {\n(function () {\n${script}\n})();\n} catch (error) { ${report}(error) }`
}

/** How to write a prototype, as taught to the model (prompts.ts). */
export const PROTOTYPE_GUIDE = `Make it a real working mini prototype: HTML for the look, plus a small vanilla JavaScript script for the behaviour.
- The HTML holds every element up front, in its starting state, styled with design-system token classes (no <script>, no <style>, no onclick). The script only wires behaviour and motion; it does not build markup, so every element stays visible and editable in the editor.
- Give the elements the script needs stable hooks: data-part="..." attributes (data-part="track", data-part="slide", data-part="dot"), plus data-dv-id values that are already in the markup you were given. Select with querySelector('[data-part="track"]'). Never select by text, by Tailwind classes or by position, so editing text or styles never breaks the script.
- Keep state in the DOM with data attributes (el.dataset.state = 'open', data-active-index on the root) and style it with Tailwind data variants written in the HTML (data-[state=open]:opacity-100), or set el.style for transforms. Don't add new Tailwind classes from the script (they may not be compiled).
- Motion: CSS transitions (transition-all duration-300 ease-out in the HTML) or the Web Animations API (el.animate). Drag and swipe with pointer events (pointerdown, pointermove, pointerup, setPointerCapture, touch-action: none on the dragged element), following the pointer while dragging and snapping with an animation on release. If you need @keyframes, add a <style> element from the script at runtime.
- Respect matchMedia('(prefers-reduced-motion: reduce)'): skip or shorten animations.
- Vanilla JS only: no imports, no libraries, no network (fetch, XHR, WebSocket are blocked), no timers that run forever, no alert/prompt, no navigation or new windows, no localStorage. The script runs once after the DOM is ready, inside the frame.
- Keep the script under about 150 lines, readable, with const/let and small functions.`

/** The answer format for a microflow with a prototype script. */
export const PROTOTYPE_FORMAT = `Then, right after the </screen> block, give the prototype script in one fenced block:
\`\`\`js
// vanilla JavaScript for this microflow
\`\`\``
