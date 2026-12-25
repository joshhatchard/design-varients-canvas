import type { DesignTokens, FrameRect } from '@shared/types'

/**
 * Generated project thumbnails: a small SVG "map" of the project's screens,
 * painted with its own design tokens, so every card looks like its project
 * even before (or without) a raster screenshot. Pure and deterministic.
 */
export interface ThumbnailInput {
  tokens: DesignTokens
  frames: Pick<FrameRect, 'x' | 'y' | 'width' | 'height'>[]
  /** Card background behind the frames (the app's canvas colour). */
  canvas?: string
}

export interface ThumbnailSize {
  width: number
  height: number
  /** Inner padding around the frames, in px. */
  padding?: number
}

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)
const r1 = (n: number) => Math.round(n * 10) / 10

/** Px value of a radius token like "10px" or "0.5rem", scaled. */
function radiusPx(value: string | undefined, scale: number): number {
  if (!value) return 0
  const n = parseFloat(value)
  if (!Number.isFinite(n)) return 0
  const px = value.trim().endsWith('rem') ? n * 16 : n
  return Math.min(px * scale, 12)
}

/** Lays the frames into the box (keeping proportions) and returns their scaled rects. */
export function fitFrames(
  frames: ThumbnailInput['frames'],
  size: ThumbnailSize,
): { rects: FrameRect[]; scale: number } {
  if (frames.length === 0) return { rects: [], scale: 1 }
  const pad = size.padding ?? 16
  const minX = Math.min(...frames.map((f) => f.x))
  const minY = Math.min(...frames.map((f) => f.y))
  const maxX = Math.max(...frames.map((f) => f.x + f.width))
  const maxY = Math.max(...frames.map((f) => f.y + f.height))
  const w = Math.max(1, maxX - minX)
  const h = Math.max(1, maxY - minY)
  const scale = Math.min((size.width - pad * 2) / w, (size.height - pad * 2) / h)
  const offX = (size.width - w * scale) / 2
  const offY = (size.height - h * scale) / 2
  return {
    scale,
    rects: frames.map((f) => ({
      x: r1(offX + (f.x - minX) * scale),
      y: r1(offY + (f.y - minY) * scale),
      width: r1(f.width * scale),
      height: r1(f.height * scale),
    })),
  }
}

/** One abstract screen: nav bar, headline, text lines, a button and cards. */
function screenGlyph(rect: FrameRect, t: DesignTokens, scale: number, i: number): string {
  const c = t.colors
  const { x, y, width: w, height: h } = rect
  const u = Math.max(w, 24) / 24 // layout unit relative to frame width
  const rad = radiusPx(t.radius.md, scale * 6)
  const parts: string[] = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r1(Math.min(rad, 4))}" fill="${esc(c.background)}" stroke="${esc(c.border)}" stroke-width="0.6"/>`,
  ]
  if (w < 14 || h < 14) return parts.join('')
  const px = x + u * 1.5
  const inner = w - u * 3
  // nav
  parts.push(
    `<rect x="${r1(px)}" y="${r1(y + u)}" width="${r1(inner * 0.22)}" height="${r1(u * 0.8)}" rx="${r1(u * 0.2)}" fill="${esc(c.foreground)}" opacity="0.85"/>`,
    `<rect x="${r1(x + w - u * 1.5 - inner * 0.16)}" y="${r1(y + u * 0.8)}" width="${r1(inner * 0.16)}" height="${r1(u * 1.2)}" rx="${r1(Math.min(rad, u * 0.6))}" fill="${esc(c.primary)}"/>`,
  )
  // hero: alternate centred and left layouts so a row of screens isn't uniform
  const centred = i % 2 === 1
  const lineW = inner * (centred ? 0.6 : 0.7)
  const lx = centred ? x + (w - lineW) / 2 : px
  const top = y + h * 0.2
  parts.push(
    `<rect x="${r1(lx)}" y="${r1(top)}" width="${r1(lineW)}" height="${r1(u * 1.6)}" rx="${r1(u * 0.3)}" fill="${esc(c.foreground)}"/>`,
    `<rect x="${r1(lx)}" y="${r1(top + u * 2.4)}" width="${r1(lineW * 0.8)}" height="${r1(u * 0.7)}" rx="${r1(u * 0.3)}" fill="${esc(c['muted-foreground'])}" opacity="0.7"/>`,
    `<rect x="${r1(centred ? x + (w - inner * 0.24) / 2 : px)}" y="${r1(top + u * 4)}" width="${r1(inner * 0.24)}" height="${r1(u * 1.4)}" rx="${r1(Math.min(rad, u * 0.7))}" fill="${esc(c.primary)}"/>`,
  )
  // cards
  const cardsTop = top + u * 7
  const cardH = Math.min(u * 6, y + h - cardsTop - u)
  if (cardH > u) {
    const gap = u
    const cw = (inner - gap * 2) / 3
    for (let k = 0; k < 3; k++)
      parts.push(
        `<rect x="${r1(px + k * (cw + gap))}" y="${r1(cardsTop)}" width="${r1(cw)}" height="${r1(cardH)}" rx="${r1(Math.min(rad, u))}" fill="${esc(k === 1 ? c.accent : c.surface)}" opacity="${k === 1 ? 0.35 : 1}"/>`,
      )
  }
  return parts.join('')
}

/** SVG markup for a project or template thumbnail. */
export function thumbnailSvg(input: ThumbnailInput, size: ThumbnailSize): string {
  const { width, height } = size
  const c = input.tokens.colors
  const bg = input.canvas ?? '#1a1a1a'
  let body: string
  if (input.frames.length === 0) {
    // Empty project: show the palette instead of frames.
    const swatches = [c.background, c.primary, c.accent, c.surface, c.foreground]
    const sw = Math.min(28, width / 10)
    const total = swatches.length * sw + (swatches.length - 1) * 8
    const sx = (width - total) / 2
    body = swatches
      .map(
        (col, i) =>
          `<rect x="${r1(sx + i * (sw + 8))}" y="${r1(height / 2 - sw / 2)}" width="${r1(sw)}" height="${r1(sw)}" rx="${r1(sw / 2)}" fill="${esc(col)}" stroke="${esc(c.border)}" stroke-width="0.6"/>`,
      )
      .join('')
  } else {
    const { rects, scale } = fitFrames(input.frames, size)
    body = rects.map((r, i) => screenGlyph(r, input.tokens, scale, i)).join('')
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${esc(bg)}"/>${body}</svg>`
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
