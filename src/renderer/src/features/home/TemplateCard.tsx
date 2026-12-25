import { useMemo } from 'react'
import { Badge } from '../../components/ui/badge'
import { templateFrames, type ProjectTemplate } from './templates'
import { Thumbnail } from './Thumbnail'

export function TemplateCard({
  template,
  onUse,
  compact,
}: {
  template: ProjectTemplate
  onUse(): void
  compact?: boolean
}) {
  const frames = useMemo(() => templateFrames(template), [template])
  return (
    <button
      type="button"
      onClick={onUse}
      data-testid={`template-${template.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-panel text-left transition-colors hover:border-line-strong focus-visible:border-brand focus-visible:outline-none"
    >
      <Thumbnail tokens={template.tokens} frames={frames} className="border-b border-line" />
      <div className="px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-ui-lg font-medium text-ink">{template.name}</span>
          {!compact && <Badge>{template.category}</Badge>}
        </div>
        {!compact && (
          <p className="mt-0.5 line-clamp-2 text-ui-md text-ink-2">{template.description}</p>
        )}
      </div>
    </button>
  )
}
