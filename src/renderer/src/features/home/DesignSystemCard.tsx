import { MoreHorizontal, Palette, Plus } from 'lucide-react'
import type { DesignSystem } from '@shared/types'
import { IconButton } from '../../components/ui/button'
import { Menu } from '../../components/ui/menu'
import { systemLabel, systemSummary } from './design-systems'

const SWATCHES = ['primary', 'foreground', 'background', 'secondary', 'muted-foreground'] as const

/** Design system card (Figma 1.1): five swatches, the display font, name and summary. */
export function DesignSystemCard({
  system,
  projectCount,
  onOpen,
  onStartProject,
}: {
  system: DesignSystem
  projectCount: number
  onOpen(): void
  onStartProject(): void
}) {
  const t = system.tokens
  const name = systemLabel(system)
  return (
    <div
      data-testid="design-system-card"
      className="group relative rounded-xl border border-line bg-panel p-4 transition-colors hover:border-line-strong"
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${name}`}
        className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-brand"
      />
      <div className="pointer-events-none flex items-start justify-between">
        <div className="flex gap-1.5">
          {SWATCHES.map((k) => (
            <span
              key={k}
              title={`${k} ${t.colors[k]}`}
              className="h-6 w-6 rounded-md"
              style={{
                background: t.colors[k],
                boxShadow: 'inset 0 0 0 1px rgb(127 127 127 / 0.25)',
              }}
            />
          ))}
        </div>
        <span
          className="text-[28px] leading-7 font-semibold text-ink"
          style={{ fontFamily: `'${t.typography.fonts.display.family}', var(--font-sans)` }}
        >
          Aa
        </span>
      </div>
      <div className="pointer-events-none mt-4 flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-ui-lg font-medium text-ink">{name}</div>
          <div className="mt-0.5 truncate text-ui text-ink-3">
            {systemSummary(system)} · {projectCount} {projectCount === 1 ? 'project' : 'projects'}
          </div>
        </div>
      </div>
      <div className="absolute right-3 bottom-3">
        <Menu
          align="end"
          trigger={(p) => (
            <IconButton
              {...p}
              size="sm"
              label={`More actions for ${name}`}
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
            >
              <MoreHorizontal />
            </IconButton>
          )}
          items={[
            { label: 'Open in project', icon: <Palette />, onSelect: onOpen },
            { label: 'New project with this system', icon: <Plus />, onSelect: onStartProject },
          ]}
        />
      </div>
    </div>
  )
}
