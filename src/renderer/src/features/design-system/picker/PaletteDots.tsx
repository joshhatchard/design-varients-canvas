import { paletteDots } from '@shared/design-system/tune'
import type { DesignTokens } from '@shared/types'
import { cn } from '../../../lib/utils'

/** Five overlapping colour dots that sum up a system (background → foreground). */
export function PaletteDots({ tokens, className }: { tokens: DesignTokens; className?: string }) {
  return (
    <span className={cn('flex -space-x-1', className)} aria-hidden>
      {paletteDots(tokens).map((c, i) => (
        <span
          key={i}
          className="h-4 w-4 rounded-full ring-2 ring-panel"
          style={{ background: c, boxShadow: 'inset 0 0 0 1px rgb(127 127 127 / 0.3)' }}
        />
      ))}
    </span>
  )
}
