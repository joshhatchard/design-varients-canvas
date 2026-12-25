import type { DesignTokens } from '@shared/types'
import { useId } from 'react'
import { cn } from '../../lib/utils'
import { ScreenFrame } from '../screens/ScreenFrame'

/**
 * A screen rendered with a given token set, scaled down to `displayWidth`.
 * Read-only: pointer events are blocked so previews never select elements.
 * Token changes are pushed to the iframe live (no reload).
 */
export function ScreenPreview({
  html,
  tokens,
  width,
  height,
  displayWidth,
  label,
  className,
}: {
  html: string
  tokens: DesignTokens
  width: number
  height: number
  displayWidth: number
  label?: string
  className?: string
}) {
  const id = useId()
  const scale = displayWidth / width
  return (
    <figure className={cn('m-0', className)}>
      <div
        className="relative overflow-hidden rounded-md border border-line bg-white"
        style={{ width: displayWidth, height: Math.round(height * scale) }}
        aria-label={label ? `Preview of ${label}` : 'Preview'}
      >
        <div
          className="pointer-events-none absolute left-0 top-0 origin-top-left"
          style={{ transform: `scale(${scale})`, width, height }}
        >
          <ScreenFrame
            frameId={`ds-preview-${id}`}
            html={html}
            tokens={tokens}
            width={width}
            height={height}
          />
        </div>
      </div>
      {label && <figcaption className="mt-1 truncate text-ui text-ink-3">{label}</figcaption>}
    </figure>
  )
}
