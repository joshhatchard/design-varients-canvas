import { ArrowRight } from 'lucide-react'
import type { DesignTokens } from '@shared/types'
import { Button } from '../../../components/ui/button'
import { fontPair } from '@shared/design-system/tune'
import { PaletteDots } from './PaletteDots'
import { SystemPreview } from './SystemPreview'

/** One of the AI's three proposals: a live mini dashboard, its name and why. */
export function OptionCard({
  label,
  rationale,
  tokens,
  onUse,
}: {
  label: string
  rationale?: string
  tokens: DesignTokens
  onUse(): void
}) {
  return (
    <div
      data-testid="system-option"
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-panel transition-colors hover:border-line-strong"
    >
      <SystemPreview tokens={tokens} label={`${label} preview`} className="border-b border-line" />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="truncate text-[15px] leading-6 font-semibold text-ink">{label}</h3>
          <PaletteDots tokens={tokens} />
        </div>
        {rationale && <p className="line-clamp-2 text-ui-lg text-ink-2">{rationale}</p>}
        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <span className="truncate text-ui-md text-ink-3">{fontPair(tokens)}</span>
          <Button
            variant="primary"
            onClick={onUse}
            aria-label={`Use ${label}`}
            className="after:absolute after:inset-0 after:content-['']"
          >
            Use this <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
