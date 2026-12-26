import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { PREVIEW_DASHBOARD, type PreviewSample } from '@shared/design-system/preview-samples'
import { forAppearance, type Appearance } from '@shared/design-system/tune'
import type { DesignTokens } from '@shared/types'
import { cn } from '../../../lib/utils'
import { ScreenFrame } from '../../screens/ScreenFrame'

/**
 * A sample screen rendered with a token set, scaled to fill its container's
 * width. Read-only (no pointer events). Token changes are pushed into the
 * iframe live, so controls update the preview instantly without a reload.
 */
export function SystemPreview({
  tokens,
  sample = PREVIEW_DASHBOARD,
  appearance,
  label,
  className,
  fallbackWidth = 320,
}: {
  tokens: DesignTokens
  sample?: PreviewSample
  /** Preview in light or dark (derived when the system has no dark colours). */
  appearance?: Appearance
  /** Accessible name, e.g. "Trust dashboard preview". */
  label?: string
  className?: string
  /** Width used before the container is measured (and in tests). */
  fallbackWidth?: number
}) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fallbackWidth)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry?.contentRect.width ?? 0)
      if (w > 0) setWidth(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const shown = useMemo(
    () => (appearance ? forAppearance(tokens, appearance) : tokens),
    [tokens, appearance],
  )
  const scale = width / sample.width
  return (
    <div
      ref={box}
      role="img"
      aria-label={label ?? `${sample.label} preview`}
      data-testid="system-preview"
      className={cn('relative w-full overflow-hidden', className)}
      style={{ height: Math.round(sample.height * scale), background: shown.colors.background }}
    >
      <div
        className="pointer-events-none absolute top-0 left-0 origin-top-left"
        style={{ transform: `scale(${scale})`, width: sample.width, height: sample.height }}
      >
        <ScreenFrame
          frameId={`ds-picker-${id}`}
          html={sample.html}
          tokens={shown}
          width={sample.width}
          height={sample.height}
          showOutlines={false}
          scrollToSelection={false}
        />
      </div>
    </div>
  )
}
