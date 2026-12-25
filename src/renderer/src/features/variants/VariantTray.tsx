import { Check, ChevronDown, ChevronUp, Columns2, Loader2, RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/button'
import { cn } from '../../lib/utils'
import { emit } from '../../lib/event-bus'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { dismissGroup, regenerateGroup } from '../../state/generation'
import { compareGroup, pickOption } from './actions'
import { activeGroupFor, groupTitle, groupVariants, variantLetter } from './model'
import { ScaledFrame } from './ScaledFrame'
import { useFlipSlot } from './useVariantKeys'
import type { Screen, VariantGroup } from '@shared/types'

const THUMB_W = 200
const THUMB_H = 125

/**
 * Docked tray above the bottom of the canvas for the active group (UI spec
 * "variant strip"): A / B / C thumbnails, click to flip that option onto the
 * screen, double-click or Use to pick, plus Compare / Regenerate / Dismiss.
 */
export function VariantTray() {
  const project = useProject((s) => s.project)
  const selected = useUI((s) => s.selectedScreenIds)
  const active = activeGroupFor(project, selected)
  if (!active) return null
  return <Tray key={active.group.id} screen={active.screen} group={active.group} />
}

function Tray({ screen, group }: { screen: Screen; group: VariantGroup }) {
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const [slot, setSlot] = useFlipSlot(screen, group)
  const [collapsed, setCollapsed] = useState(false)
  const options = groupVariants(screen, group)
  const shown = slot > 0 ? options[slot - 1] : undefined
  const elementId = group.scope.kind === 'element' ? group.scope.elementId : null

  return (
    <div
      data-testid="variant-tray"
      // Centre on the canvas area not covered by floating panels (Workspace sets the vars).
      style={{
        left: 'calc(var(--dv-safe-left, 0px) + (100% - var(--dv-safe-left, 0px) - var(--dv-safe-right, 0px)) / 2)',
        maxWidth: 'calc(100% - var(--dv-safe-left, 0px) - var(--dv-safe-right, 0px) - 24px)',
      }}
      className="pointer-events-auto absolute bottom-[60px] z-10 -translate-x-1/2 rounded-xl border border-line bg-panel p-2 shadow-2xl"
    >
      <div className="flex items-center gap-2 px-1 pb-1">
        {group.status === 'generating' && <Loader2 className="h-3 w-3 animate-spin text-ink-3" />}
        <button
          className="min-w-0 flex-1 truncate text-left text-ui text-ink-2 hover:text-ink"
          onClick={() =>
            emit({ type: 'canvas/focus-group', screenId: screen.id, groupId: group.id })
          }
          title="Show on canvas (G)"
        >
          {screen.name} · {groupTitle(group)}
        </button>
        {shown?.status === 'ready' && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => pickOption(screen.id, group.id, shown.id)}
          >
            <Check className="h-3 w-3" /> Use {variantLetter(slot - 1)}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          title="Compare"
          onClick={() => compareGroup(screen, group)}
        >
          <Columns2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title="Regenerate"
          onClick={() => void regenerateGroup(screen.id, group.id)}
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title={collapsed ? 'Show thumbnails' : 'Hide thumbnails'}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title="Dismiss (kept in history)"
          onClick={() => dismissGroup(screen.id, group.id)}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      {!collapsed && (
        <div className="flex gap-2 overflow-x-auto">
          {options.map((v, i) => (
            <button
              key={v.id}
              data-testid="tray-thumb"
              className={cn(
                'shrink-0 rounded-md border-2 text-left',
                slot === i + 1 ? 'border-brand' : 'border-transparent hover:border-line-strong',
              )}
              style={{ width: THUMB_W + 4 }}
              disabled={!v.html}
              title={v.rationale ?? v.label}
              onClick={() => setSlot(slot === i + 1 ? 0 : i + 1)}
              onDoubleClick={() => v.status === 'ready' && pickOption(screen.id, group.id, v.id)}
            >
              <div className="overflow-hidden rounded-[4px]">
                {v.html ? (
                  <ScaledFrame
                    frameId={`${screen.id}:${v.id}:tray`}
                    html={v.html}
                    tokens={tokens}
                    frameWidth={screen.frame.width}
                    frameHeight={screen.frame.height}
                    width={THUMB_W}
                    cropHeight={THUMB_H}
                    highlightId={elementId}
                    streaming={v.status === 'streaming'}
                  />
                ) : (
                  <div
                    className="flex items-center justify-center bg-panel-2 text-ui text-ink-3"
                    style={{ width: THUMB_W, height: THUMB_H }}
                  >
                    {v.status === 'error' ? 'Failed' : 'Generating…'}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 px-1 py-1 text-ui">
                <span className="font-semibold text-ink">{variantLetter(i)}</span>
                <span className="truncate text-ink-2">{v.label}</span>
                <span className="ml-auto text-ink-3">{i + 1}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
