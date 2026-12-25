import { useEffect, useRef, useState } from 'react'
import { Copy, ExternalLink, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import type { Project, ProjectSummary } from '@shared/types'
import { IconButton } from '../../components/ui/button'
import { Menu } from '../../components/ui/menu'
import { cn } from '../../lib/utils'
import { systemLabel } from './design-systems'
import { formatEdited } from './project-actions'
import { Thumbnail } from './Thumbnail'

const EMPTY_FRAMES: never[] = []

export function ProjectCard({
  summary,
  project,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
}: {
  summary: ProjectSummary
  project?: Project | null
  onOpen(): void
  onRename(name: string): void
  onDuplicate(): void
  onDelete(): void
}) {
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(summary.name)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (renaming) input.current?.select()
  }, [renaming])

  const frames = project?.screens.map((s) => s.frame) ?? EMPTY_FRAMES
  const commit = () => {
    setRenaming(false)
    if (draft.trim() && draft.trim() !== summary.name) onRename(draft.trim())
    else setDraft(summary.name)
  }

  return (
    <div
      data-testid="project-card"
      className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-panel transition-colors hover:border-line-strong focus-within:border-brand"
    >
      <button
        type="button"
        onClick={onOpen}
        onDoubleClick={onOpen}
        aria-label={`Open ${summary.name}`}
        className="block text-left outline-none"
      >
        <Thumbnail
          src={summary.thumbnail}
          tokens={project?.designSystem.tokens}
          frames={frames}
          className="border-b border-line"
        />
      </button>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          {renaming ? (
            <input
              ref={input}
              aria-label="Project name"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit()
                if (e.key === 'Escape') {
                  e.preventDefault()
                  setDraft(summary.name)
                  setRenaming(false)
                }
              }}
              className="h-6 w-full rounded-[4px] border border-brand bg-panel-2 px-1.5 text-ui-lg font-medium text-ink outline-none"
            />
          ) : (
            <div
              className="truncate text-ui-lg font-medium text-ink"
              onDoubleClick={() => setRenaming(true)}
              title={summary.name}
            >
              {summary.name}
            </div>
          )}
          <div className="mt-0.5 truncate text-ui text-ink-3">
            {formatEdited(summary.updatedAt)} · {summary.screenCount}{' '}
            {summary.screenCount === 1 ? 'screen' : 'screens'}
          </div>
        </div>
        {project && (
          <span className="max-w-24 shrink-0 truncate rounded-[4px] border border-line px-1.5 py-px text-ui text-ink-2">
            {systemLabel(project.designSystem)}
          </span>
        )}
        <Menu
          align="end"
          trigger={(p) => (
            <IconButton
              {...p}
              size="sm"
              label={`More actions for ${summary.name}`}
              className={cn(
                'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
                p['aria-expanded'] && 'opacity-100',
              )}
            >
              <MoreHorizontal />
            </IconButton>
          )}
          items={[
            { label: 'Open', icon: <ExternalLink />, onSelect: onOpen },
            { label: 'Rename', icon: <Pencil />, onSelect: () => setRenaming(true) },
            { label: 'Duplicate', icon: <Copy />, onSelect: onDuplicate },
            'separator',
            { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: onDelete },
          ]}
        />
      </div>
    </div>
  )
}
