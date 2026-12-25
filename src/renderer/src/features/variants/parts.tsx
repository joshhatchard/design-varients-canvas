import type { CSSProperties } from 'react'
import { cn } from '../../lib/utils'

/**
 * The "A / B / C" chip from the Figma frames: filled accent when that option is
 * the one shown or focused, quiet grey otherwise. `px` scales it (canvas-space
 * chips pass px / zoom so they stay the same size on screen).
 */
export function LetterChip({
  letter,
  active,
  px = (n) => n,
  className,
}: {
  letter: string
  active?: boolean
  px?: (n: number) => number
  className?: string
}) {
  const style: CSSProperties = {
    minWidth: px(18),
    height: px(18),
    fontSize: px(11),
    borderRadius: px(4),
    padding: `0 ${px(4)}px`,
  }
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-medium',
        active ? 'bg-brand text-white' : 'bg-panel-2 text-ink-2',
        className,
      )}
      style={style}
    >
      {letter}
    </span>
  )
}
