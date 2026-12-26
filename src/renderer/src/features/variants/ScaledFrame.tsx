import type { DesignTokens, ElementId } from '@shared/types'
import { ScreenFrame } from '../screens/ScreenFrame'

/**
 * A screen frame rendered at its real size and scaled down to `width`, cropped
 * to `cropHeight` (scaled px) when given. Used by compare mode and the tray.
 */
export function ScaledFrame({
  frameId,
  html,
  tokens,
  frameWidth,
  frameHeight,
  width,
  cropHeight,
  highlightId,
  scrollToId,
  streaming,
}: {
  frameId: string
  html: string
  tokens: DesignTokens
  frameWidth: number
  frameHeight: number
  width: number
  cropHeight?: number
  highlightId?: ElementId | null
  /** Open scrolled to this element (see ScreenFrame). */
  scrollToId?: ElementId | null
  streaming?: boolean
}) {
  const scale = width / frameWidth
  const height = cropHeight ?? frameHeight * scale
  return (
    <div
      className="relative overflow-hidden bg-[var(--dv-page-bg,white)]"
      style={{ width, height }}
    >
      <div
        className="pointer-events-none absolute left-0 top-0 origin-top-left"
        style={{ width: frameWidth, height: frameHeight, transform: `scale(${scale})` }}
      >
        <ScreenFrame
          frameId={frameId}
          html={html}
          tokens={tokens}
          width={frameWidth}
          height={frameHeight}
          highlightId={highlightId}
          scrollToId={scrollToId}
          streaming={streaming}
        />
      </div>
    </div>
  )
}
