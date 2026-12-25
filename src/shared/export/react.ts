import { tokensToThemeCss, googleFontsUrl } from '../design-system/css'
import type { DesignTokens } from '../types/design-system'
import { cleanScreenHtml } from './sanitize'

/**
 * HTML → React (JSX + Tailwind) conversion for export. String based so it runs
 * anywhere. Removes data-dv-id attributes, scripts and event handlers (see
 * sanitize.ts), escapes braces in text, and maps HTML attributes to their
 * React names (class → className, value → defaultValue, ...).
 */
const VOID = [
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]
const ATTR_MAP: Record<string, string> = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  readonly: 'readOnly',
  maxlength: 'maxLength',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  autocomplete: 'autoComplete',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  viewbox: 'viewBox',
  srcset: 'srcSet',
  crossorigin: 'crossOrigin',
  enctype: 'encType',
  'accept-charset': 'acceptCharset',
  'xlink:href': 'xlinkHref',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-miterlimit': 'strokeMiterlimit',
  'stroke-opacity': 'strokeOpacity',
  'fill-opacity': 'fillOpacity',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
  'text-anchor': 'textAnchor',
  'font-size': 'fontSize',
  'font-weight': 'fontWeight',
  'font-family': 'fontFamily',
  'dominant-baseline': 'dominantBaseline',
  // Uncontrolled form fields: plain `value`/`checked` would make React inputs read-only.
  value: 'defaultValue',
  checked: 'defaultChecked',
}

const BOOL_MAP: Record<string, string> = {
  checked: 'defaultChecked',
  readonly: 'readOnly',
  autofocus: 'autoFocus',
  novalidate: 'noValidate',
}

export function htmlToJsx(html: string): string {
  let out = cleanScreenHtml(html)
  out = out.replace(/<!--[\s\S]*?-->/g, '')
  // Braces in text would be read as JSX expressions.
  out = out.replace(
    />([^<]+)</g,
    (_m, text: string) => `>${text.replace(/[{}]/g, (c) => `{'${c}'}`)}<`,
  )
  out = out.replace(
    /<([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g,
    (_m, tag: string, attrs: string, selfClose: string) => {
      const lower = tag.toLowerCase()
      const a = attrs
        // React warns on <option selected>; drop it rather than rewrite the <select>.
        .replace(/\sselected(?:="[^"]*")?(?=[\s/>]|$)/g, '')
        // `disabled=""` → `disabled` (an empty string is false in React).
        .replace(
          /\s(disabled|checked|readonly|required|multiple|autofocus|hidden|open|novalidate)=(?:""|"\1")/gi,
          ' $1',
        )
        .replace(
          /\s(checked|readonly|autofocus|novalidate)(?=[\s/>]|$)/gi,
          (_x, name: string) => ` ${BOOL_MAP[name.toLowerCase()]}`,
        )
        .replace(/\s([a-zA-Z-:]+)(?==)/g, (_x, name: string) => {
          const key = name.toLowerCase()
          // `value` only means defaultValue on form fields (not <button>, <li>, <option>).
          if (key === 'value' && !['input', 'textarea', 'select'].includes(lower)) return ' value'
          return ` ${ATTR_MAP[key] ?? name}`
        })
        .replace(/\sstyle="([^"]*)"/g, (_x, css: string) => ` style={${styleToObject(css)}}`)
      const isVoid = VOID.includes(lower)
      return `<${tag}${a}${isVoid || selfClose ? ' /' : ''}>`
    },
  )
  out = out.replace(new RegExp(`</(${VOID.join('|')})>`, 'gi'), '')
  return out
}

function styleToObject(css: string): string {
  const pairs = css
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const i = d.indexOf(':')
      const k = d
        .slice(0, i)
        .trim()
        .replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase())
      return `${JSON.stringify(k)}: ${JSON.stringify(d.slice(i + 1).trim())}`
    })
  return `{ ${pairs.join(', ')} }`
}

export function componentName(screenName: string): string {
  const n = screenName
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join('')
  return /^[A-Z]/.test(n) ? n : `Screen${n}`
}

export function screenToReactFile(
  name: string,
  html: string,
  component = componentName(name),
): string {
  return `export default function ${component}() {\n  return (\n    <>\n${htmlToJsx(html)
    .split('\n')
    .map((l) => '      ' + l)
    .join('\n')}\n    </>\n  )\n}\n`
}

export function themeCssFile(tokens: DesignTokens): string {
  const fonts = googleFontsUrl(tokens)
  return `${fonts ? `@import url('${fonts}');\n` : ''}@import 'tailwindcss';\n\n${tokensToThemeCss(tokens)}\n`
}
