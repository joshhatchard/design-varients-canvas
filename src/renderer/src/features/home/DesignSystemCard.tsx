import { Palette, Plus } from 'lucide-react'
import type { DesignSystem } from '@shared/types'
import { Button } from '../../components/ui/button'

const SWATCHES = ['primary', 'accent', 'secondary', 'surface', 'background', 'foreground'] as const

export function DesignSystemCard({
  system,
  projectName,
  onOpen,
  onStartProject,
}: {
  system: DesignSystem
  projectName: string
  onOpen(): void
  onStartProject(): void
}) {
  const t = system.tokens
  const display = t.typography.fonts.display.family
  const sans = t.typography.fonts.sans.family
  return (
    <div
      data-testid="design-system-card"
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-panel"
    >
      <div
        className="flex h-[168px] flex-col justify-between border-b border-line p-4"
        style={{ background: t.colors.background, color: t.colors.foreground }}
      >
        <div className="flex gap-1.5">
          {SWATCHES.map((k) => (
            <span
              key={k}
              title={`${k} ${t.colors[k]}`}
              className="h-6 w-6 rounded-full"
              style={{ background: t.colors[k], boxShadow: `inset 0 0 0 1px ${t.colors.border}` }}
            />
          ))}
        </div>
        <div>
          <div
            style={{ fontFamily: `'${display}', sans-serif` }}
            className="text-[28px] leading-8 font-semibold"
          >
            Aa
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className="px-3 py-1 text-[12px] font-medium"
              style={{
                background: t.colors.primary,
                color: t.colors['primary-foreground'],
                borderRadius: t.radius.md,
                fontFamily: `'${sans}', sans-serif`,
              }}
            >
              Button
            </span>
            <span
              className="px-3 py-1 text-[12px]"
              style={{
                border: `1px solid ${t.colors.border}`,
                borderRadius: t.radius.md,
                fontFamily: `'${sans}', sans-serif`,
              }}
            >
              Secondary
            </span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-ui-lg font-medium text-ink">{system.name}</div>
          <div className="truncate text-ui text-ink-3">
            {display === sans ? display : `${display} / ${sans}`} · in {projectName}
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={onOpen} aria-label={`Open ${system.name}`}>
          <Palette className="h-3.5 w-3.5" /> Open
        </Button>
        <Button size="sm" onClick={onStartProject} aria-label={`New project with ${system.name}`}>
          <Plus className="h-3.5 w-3.5" /> Use
        </Button>
      </div>
    </div>
  )
}
