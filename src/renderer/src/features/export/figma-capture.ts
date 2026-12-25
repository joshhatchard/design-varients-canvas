import {
  colorTokenIndex,
  cssColorToFigma,
  radiusTokenIndex,
  type FColor,
  type FFill,
  type FFrame,
  type FImage,
  type FNode,
  type FScreen,
  type FShadow,
  type FText,
  type FTokens,
} from '@shared/export/figma-format'
import { inlineImageSrc } from './png'
import type { RenderedScreen } from './render'

/**
 * Reads a rendered screen (features/export/render.ts) into the plain tree the
 * Figma plugin builds frames from: every element box with its background,
 * border, corner radii and shadows; every text run with its font; SVGs as
 * markup; images inlined. Positions come from the browser's own layout, so
 * the Figma frame matches the canvas.
 */
export interface CaptureOptions {
  name: string
  canvasX?: number
  canvasY?: number
  tokens: FTokens
  /** Fetch remote images into data URLs (default true). */
  inlineImages?: boolean
  signal?: AbortSignal
}

interface Ctx {
  win: Window
  colorToken: (c: FColor) => string | undefined
  radiusToken: (r: number) => string | undefined
  images: { node: FImage; src: string }[]
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'META', 'LINK', 'TITLE'])

const num = (v: string) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : 0
}
const round = (n: number) => Math.round(n * 100) / 100

function fill(css: string, ctx: Ctx): FFill | null {
  const color = cssColorToFigma(css)
  if (!color || color.a === 0) return null
  const token = ctx.colorToken(color)
  return token ? { color, token } : { color }
}

function cornerRadii(
  cs: CSSStyleDeclaration,
  w: number,
  h: number,
): [number, number, number, number] {
  const r = (v: string) => (v.endsWith('%') ? (num(v) / 100) * Math.min(w, h) : num(v))
  return [
    r(cs.borderTopLeftRadius),
    r(cs.borderTopRightRadius),
    r(cs.borderBottomRightRadius),
    r(cs.borderBottomLeftRadius),
  ].map((v) => Math.min(v, Math.min(w, h) / 2)) as [number, number, number, number]
}

/** Parses `box-shadow` as computed (colour first in Chrome). */
export function parseBoxShadow(css: string): FShadow[] {
  if (!css || css === 'none') return []
  const out: FShadow[] = []
  // Split on commas outside parentheses.
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of css) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  parts.push(cur)
  for (const p of parts) {
    const colorMatch =
      /(rgba?\([^)]*\)|color\([^)]*\)|oklab\([^)]*\)|oklch\([^)]*\)|#[0-9a-f]{3,8})/i.exec(p)
    const color = colorMatch ? cssColorToFigma(colorMatch[1]!) : { r: 0, g: 0, b: 0, a: 0.25 }
    const rest = (colorMatch ? p.replace(colorMatch[1]!, '') : p).trim()
    const inset = /\binset\b/.test(rest)
    const lengths = rest
      .replace(/\binset\b/, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(num)
    if (!color || color.a === 0 || lengths.length < 2) continue
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths
    if (x === 0 && y === 0 && blur === 0 && spread === 0) continue
    out.push({ color, x, y, blur, spread, inset })
  }
  return out
}

function nameFor(el: Element): string {
  const tag = el.tagName.toLowerCase()
  const label = el.getAttribute('aria-label') ?? el.getAttribute('alt')
  const text =
    label ??
    (['button', 'a', 'h1', 'h2', 'h3', 'h4', 'label', 'li'].includes(tag)
      ? el.textContent?.trim().replace(/\s+/g, ' ').slice(0, 32)
      : '')
  return text ? `${tag}: ${text}` : tag
}

function textAlign(cs: CSSStyleDeclaration): FText['align'] {
  const a = cs.textAlign
  if (a === 'center') return 'CENTER'
  if (a === 'right' || (a === 'end' && cs.direction !== 'rtl')) return 'RIGHT'
  if (a === 'justify') return 'JUSTIFIED'
  return 'LEFT'
}

function applyTransform(text: string, transform: string): string {
  if (transform === 'uppercase') return text.toUpperCase()
  if (transform === 'lowercase') return text.toLowerCase()
  if (transform === 'capitalize') return text.replace(/\b\p{L}/gu, (c) => c.toUpperCase())
  return text
}

function captureText(node: Text, parent: Element, origin: DOMRect, ctx: Ctx): FText | null {
  const cs = ctx.win.getComputedStyle(parent)
  const pre = cs.whiteSpace.startsWith('pre')
  let chars = node.data
  if (!pre) chars = chars.replace(/\s+/g, ' ')
  if (!chars.trim()) return null
  const range = parent.ownerDocument.createRange()
  range.selectNodeContents(node)
  const rect = range.getBoundingClientRect()
  const lines = range.getClientRects().length
  if (rect.width === 0 && rect.height === 0) return null
  // Leading/trailing spaces collapse at line edges; keep the inner text.
  if (!pre) chars = chars.trim()
  const color = fill(cs.color, ctx) ?? { color: { r: 0, g: 0, b: 0, a: 1 } }
  const deco = cs.textDecorationLine
  // The range covers glyph boxes; Figma lays text out in line boxes. With a set
  // line height, centre each line box on its glyphs so baselines match.
  const lineHeight = cs.lineHeight === 'normal' ? null : num(cs.lineHeight)
  let top = rect.top
  let height = rect.height
  if (lineHeight && lines > 0) {
    const glyph = rect.height / lines
    top = rect.top + (glyph - lineHeight) / 2
    height = lineHeight * lines
  }
  return {
    type: 'text',
    name: chars.slice(0, 40),
    x: round(rect.left - origin.left),
    y: round(top - origin.top),
    w: round(rect.width),
    h: round(height),
    characters: applyTransform(chars, cs.textTransform),
    fontFamily: (cs.fontFamily.split(',')[0] ?? 'Inter').trim().replace(/^["']|["']$/g, ''),
    fontWeight: num(cs.fontWeight) || 400,
    italic: cs.fontStyle === 'italic' || cs.fontStyle.startsWith('oblique'),
    fontSize: num(cs.fontSize),
    lineHeight,
    letterSpacing: cs.letterSpacing === 'normal' ? 0 : num(cs.letterSpacing),
    align: textAlign(cs),
    fill: color,
    ...(deco.includes('underline')
      ? { decoration: 'UNDERLINE' as const }
      : deco.includes('line-through')
        ? { decoration: 'STRIKETHROUGH' as const }
        : {}),
    wrap: lines > 1,
    ...(num(cs.opacity) < 1 ? { opacity: num(cs.opacity) } : {}),
  }
}

function captureSvg(el: SVGSVGElement, rect: DOMRect, origin: DOMRect, ctx: Ctx): FNode {
  const cs = ctx.win.getComputedStyle(el)
  const clone = el.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(round(rect.width)))
  clone.setAttribute('height', String(round(rect.height)))
  clone.removeAttribute('class')
  const color = cssColorToFigma(cs.color)
  const hex = color
    ? `#${[color.r, color.g, color.b]
        .map((n) =>
          Math.round(n * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')}`
    : '#000000'
  const markup = new XMLSerializer().serializeToString(clone).replace(/currentColor/gi, hex)
  return {
    type: 'svg',
    name: nameFor(el),
    x: round(rect.left - origin.left),
    y: round(rect.top - origin.top),
    w: round(rect.width),
    h: round(rect.height),
    svg: markup,
  }
}

function captureElement(el: Element, origin: DOMRect, ctx: Ctx): FNode[] {
  if (SKIP.has(el.tagName)) return []
  const cs = ctx.win.getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden') return []
  const rect = el.getBoundingClientRect()

  if (el.tagName.toLowerCase() === 'svg') {
    return rect.width && rect.height ? [captureSvg(el as SVGSVGElement, rect, origin, ctx)] : []
  }
  if (el.tagName === 'IMG') {
    if (!rect.width || !rect.height) return []
    const node: FImage = {
      type: 'image',
      name: nameFor(el),
      x: round(rect.left - origin.left),
      y: round(rect.top - origin.top),
      w: round(rect.width),
      h: round(rect.height),
      src: null,
      fit: cs.objectFit === 'contain' ? 'FIT' : 'FILL',
      radius: cornerRadii(cs, rect.width, rect.height),
    }
    const src = (el as HTMLImageElement).currentSrc || el.getAttribute('src')
    if (src) ctx.images.push({ node, src })
    return [node]
  }

  const children: FNode[] = []
  for (const child of el.childNodes) {
    if (child.nodeType === 3) {
      const t = captureText(child as Text, el, rect, ctx)
      if (t) children.push(t)
    } else if (child.nodeType === 1) children.push(...captureElement(child as Element, rect, ctx))
  }

  const fills: FFill[] = []
  const bg = fill(cs.backgroundColor, ctx)
  if (bg) fills.push(bg)
  const borderW = num(cs.borderTopWidth)
  const uniformBorder =
    borderW > 0 &&
    cs.borderTopStyle !== 'none' &&
    [cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].every(
      (w) => Math.abs(num(w) - borderW) < 0.01,
    )
  const strokeFill = uniformBorder ? fill(cs.borderTopColor, ctx) : null
  const shadows = parseBoxShadow(cs.boxShadow)
  const radius = cornerRadii(cs, rect.width, rect.height)
  const hasBox = fills.length || strokeFill || shadows.length || radius.some((r) => r > 0)

  // A zero-size or invisible wrapper adds nothing: lift its children into the parent.
  if ((!rect.width || !rect.height) && !hasBox) {
    const dx = rect.left - origin.left
    const dy = rect.top - origin.top
    return children.map((c) => ({ ...c, x: round(c.x + dx), y: round(c.y + dy) }))
  }

  const frame: FFrame = {
    type: 'frame',
    name: nameFor(el),
    x: round(rect.left - origin.left),
    y: round(rect.top - origin.top),
    w: round(rect.width),
    h: round(rect.height),
    fills,
    children,
  }
  if (strokeFill) frame.stroke = { fill: strokeFill, weight: borderW }
  if (radius.some((r) => r > 0)) {
    frame.radius = radius.map(round) as FFrame['radius']
    const token = radius.every((r) => r === radius[0]) ? ctx.radiusToken(radius[0]) : undefined
    if (token) frame.radiusToken = token
  }
  if (shadows.length) frame.shadows = shadows
  if (cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.overflowY === 'hidden')
    frame.clip = true
  const opacity = num(cs.opacity)
  if (opacity < 1) frame.opacity = opacity
  return [frame]
}

export async function captureForFigma(
  screen: RenderedScreen,
  opts: CaptureOptions,
): Promise<FScreen> {
  const doc = screen.doc
  const win = doc.defaultView
  if (!win) throw new Error('Screen is not rendered')
  const ctx: Ctx = {
    win,
    colorToken: colorTokenIndex(opts.tokens.colors),
    radiusToken: radiusTokenIndex(opts.tokens.radius),
    images: [],
  }
  const body = doc.body
  const origin = new DOMRect(0, 0, screen.width, screen.contentHeight)
  const bodyCs = win.getComputedStyle(body)
  const htmlCs = win.getComputedStyle(doc.documentElement)
  const bg = fill(bodyCs.backgroundColor, ctx) ?? fill(htmlCs.backgroundColor, ctx)
  const children: FNode[] = []
  for (const child of body.childNodes) {
    if (child.nodeType === 1) children.push(...captureElement(child as Element, origin, ctx))
    else if (child.nodeType === 3) {
      const t = captureText(child as Text, body, origin, ctx)
      if (t) children.push(t)
    }
  }
  if (opts.inlineImages !== false)
    await Promise.all(
      ctx.images.map(async ({ node, src }) => {
        node.src = await inlineImageSrc(src, doc.baseURI, opts.signal)
      }),
    )
  return {
    name: opts.name,
    width: screen.width,
    height: screen.contentHeight,
    canvasX: opts.canvasX ?? 0,
    canvasY: opts.canvasY ?? 0,
    root: {
      type: 'frame',
      name: opts.name,
      x: 0,
      y: 0,
      w: screen.width,
      h: screen.contentHeight,
      fills: bg ? [bg] : [{ color: { r: 1, g: 1, b: 1, a: 1 } }],
      clip: true,
      children,
    },
  }
}
