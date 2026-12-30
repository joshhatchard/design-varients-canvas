import { MoreHorizontal, Plus, SlidersHorizontal } from 'lucide-react'
import type { DesignSystem } from '@shared/types'
import { IconButton } from '../../../components/ui/button'
import { Menu } from '../../../components/ui/menu'
import { systemLabel } from '../../home/design-systems'
import { fontPair } from '@shared/design-system/tune'
import { PaletteDots } from './PaletteDots'
import { SystemPreview } from './SystemPreview'

/**
 * A saved design system on home: what it looks like on a small dashboard,
 * then its name, fonts, palette and how many projects use it.
 */
export function SystemCard({
  system,
  projectCount,
  onOpen,
  onStartProject,
}: {
  system: DesignSystem
  projectCount?: number
  onOpen(): void
  onStartProject(): void
}) {
  const name = systemLabel(system)
  const t = system.tokens
  return (
    <div
      data-testid="design-system-card"
      className="group relative overflow-hidden rounded-xl border border-line bg-panel transition-colors hover:border-line-strong"
    >
      <SystemPreview tokens={t} label={`${name} preview`} className="border-b border-line" />
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${name}`}
        className="absolute inset-0 z-10 rounded-xl focus-visible:outline-2 focus-visible:outline-brand"
      />
      <div className="flex items-center gap-3 px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="truncate text-ui-lg font-medium text-ink">{name}</div>
          <div className="mt-1 truncate text-ui-md text-ink-3">
            {fontPair(t)}
            {projectCount !== undefined &&
              ` · ${projectCount} ${projectCount === 1 ? 'project' : 'projects'}`}
          </div>
        </div>
        <PaletteDots tokens={t} />
        <div className="relative z-20">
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
              { label: 'Fine-tune', icon: <SlidersHorizontal />, onSelect: onOpen },
              { label: 'New project with this system', icon: <Plus />, onSelect: onStartProject },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
