import { useMemo } from 'react'
import type { DesignTokens, FrameRect } from '@shared/types'
import { cn } from '../../lib/utils'
import { svgDataUrl, thumbnailSvg } from './thumbnail-svg'

/** Card thumbnail: a stored image if the project has one, else a generated map of its screens. */
export function Thumbnail({
  src,
  tokens,
  frames,
  className,
}: {
  src?: string
  tokens?: DesignTokens
  frames?: Pick<FrameRect, 'x' | 'y' | 'width' | 'height'>[]
  className?: string
}) {
  const generated = useMemo(
    () =>
      !src && tokens
        ? svgDataUrl(
            thumbnailSvg(
              { tokens, frames: frames ?? [], canvas: 'none' },
              { width: 560, height: 336, padding: 28 },
            ),
          )
        : null,
    [src, tokens, frames],
  )
  const url = src ?? generated
  return (
    <div className={cn('relative aspect-[5/3] overflow-hidden bg-canvas', className)}>
      {url ? (
        <img src={url} alt="" draggable={false} className="h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 animate-pulse bg-panel-2/60" />
      )}
    </div>
  )
}
