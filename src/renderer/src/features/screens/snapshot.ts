import { sanitizeScreenHtml, sanitizeStyle } from '@shared/html/sanitize'

/**
 * Static snapshots of a screen frame, for frames the canvas has culled (off
 * screen or at low zoom). A live frame keeps its latest snapshot in the cache
 * (snapshot-cache.ts); ScreenSnapshot renders it with no iframe and no script.
 *
 * A snapshot is the frame's current DOM plus the CSS Tailwind compiled inside
 * it. Rendering that in a shadow root is crisp at any zoom, loads images and
 * fonts the normal way, and is far cheaper than an iframe (which runs its own
 * Tailwind compiler). Rasterising to a bitmap inside the sandboxed frame was
 * the alternative, but SVG foreignObject can't load cross-origin images or web
 * fonts, so those screens would come out blank or in fallback fonts.
 */
export interface FrameSnapshot {
  /** Sanitised screen HTML (contents of #dv-root). */
  html: string
  /** CSS compiled in the frame, already rewritten for a shadow root (prepareSnapshotCss). */
  css: string
  fontsUrl: string | null
  /** Frame viewport size and scroll position when taken. */
  width: number
  height: number
  scrollY: number
  contentHeight: number
  takenAt: number
}

/** Raw capture as the frame posts it (see protocol.ts `snapshot`). */
export interface RawFrameSnapshot {
  html: string
  css: string
  fontsUrl: string | null
  viewportWidth: number
  viewportHeight: number
  scrollY: number
  contentHeight: number
}

export const SNAPSHOT_CONTAINER = 'dv-frame'

/** Only width conditions can become container queries; hover, colour scheme etc. stay media queries. */
function isWidthOnly(condition: string): boolean {
  const groups = condition.match(/\([^()]*\)/g)
  if (!groups) return false
  const rest = condition.replace(/\([^()]*\)/g, '').replace(/\b(and|only|screen|all)\b/gi, '')
  return /^[\s,]*$/.test(rest) && groups.every((g) => /\b(min-|max-)?width\b/i.test(g))
}

/**
 * Rewrite frame CSS so it behaves the same inside a shadow root sized like the
 * frame: width media queries become container queries on the host, viewport
 * units follow the host, and nothing can import or fetch from unsafe places.
 */
export function prepareSnapshotCss(css: string): string {
  return (
    css
      .replace(/@import[^;]*;/gi, '')
      .replace(/@media\s*([^{]+)\{/g, (whole, cond: string) =>
        isWidthOnly(cond)
          ? `@container ${SNAPSHOT_CONTAINER} ${cond.replace(/\b(only\s+)?screen\s+and\s+/gi, '').trim()} {`
          : whole,
      )
      .replace(/(-?\d*\.?\d+)[dsl]?vh\b/g, 'calc($1 * var(--dv-vh, 1vh))')
      .replace(/(-?\d*\.?\d+)[dsl]?vw\b/g, '$1cqw')
      .replace(/:root\b/g, ':host')
      // Same url() rules as inline styles on screens.
      .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (whole) => (sanitizeStyle(whole) ? whole : 'none'))
      .replace(/expression\s*\(|javascript\s*:|(?<![\w-])behavior\s*:|-moz-binding/gi, 'invalid:')
  )
}

export function toSnapshot(raw: RawFrameSnapshot, now = Date.now()): FrameSnapshot {
  return {
    html: sanitizeScreenHtml(raw.html),
    css: prepareSnapshotCss(raw.css),
    fontsUrl: raw.fontsUrl && /^https:\/\//.test(raw.fontsUrl) ? raw.fontsUrl : null,
    width: raw.viewportWidth,
    height: raw.viewportHeight,
    scrollY: Math.max(0, raw.scrollY),
    contentHeight: raw.contentHeight,
    takenAt: now,
  }
}
