import { tokensToThemeCss, googleFontsUrl } from '../design-system/css'
import type { DesignTokens } from '../types/design-system'

/**
 * HTML → React (JSX + Tailwind) conversion for export. String based so it runs
 * anywhere. Removes data-dv-id attributes.
 * TODO(export workstream): split repeated blocks into components, convert
 * inline style strings to objects, add a Vite project skeleton, Figma export.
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
}

export function htmlToJsx(html: string): string {
  let out = html.replace(/\s+data-dv-id="[^"]*"/g, '')
  out = out.replace(/<!--([\s\S]*?)-->/g, '{/*$1*/}')
  out = out.replace(
    /<([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g,
    (_m, tag: string, attrs: string, selfClose: string) => {
      const a = attrs
        .replace(
          /\s([a-zA-Z-:]+)=/g,
          (_x, name: string) => ` ${ATTR_MAP[name.toLowerCase()] ?? name}=`,
        )
        .replace(/\sstyle="([^"]*)"/g, (_x, css: string) => ` style={${styleToObject(css)}}`)
      const isVoid = VOID.includes(tag.toLowerCase())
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

export function screenToReactFile(name: string, html: string): string {
  return `export default function ${componentName(name)}() {\n  return (\n    <>\n${htmlToJsx(html)
    .split('\n')
    .map((l) => '      ' + l)
    .join('\n')}\n    </>\n  )\n}\n`
}

export function themeCssFile(tokens: DesignTokens): string {
  const fonts = googleFontsUrl(tokens)
  return `${fonts ? `@import url('${fonts}');\n` : ''}@import 'tailwindcss';\n\n${tokensToThemeCss(tokens)}\n`
}
