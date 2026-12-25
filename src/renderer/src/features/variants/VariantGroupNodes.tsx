import type { Screen, VariantGroup } from '@shared/types'
import { Check, Loader2, X } from 'lucide-react'
import { useProject } from '../../state/project-store'
import { cancelGroup } from '../../state/generation'
import { ScreenFrame } from '../screens/ScreenFrame'
import type { FrameToApp } from '../screens/protocol'
import { groupFramePositions } from '../canvas/layout'

/**
 * An open variant group drawn on the canvas as a row of frames under its screen,
 * each with a Pick button. Picking makes it the screen's current variant.
 * TODO(variants workstream): flip-in-place for element variants (arrow keys on
 * the screen cycle options), compare mode, "more like this", keyboard 1..N to pick.
 */
export function VariantGroupNodes({
  screen,
  group,
  zoom,
  onWheel,
}: {
  screen: Screen
  group: VariantGroup
  zoom: number
  onWheel: (dx: number, dy: number, zoomGesture: boolean, cx: number, cy: number) => void
}) {
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const pick = useProject((s) => s.pickVariant)
  const setStatus = useProject((s) => s.setGroupStatus)
  const positions = groupFramePositions(screen, group)
  const fs = (px: number) => px / zoom

  const onMsg = (m: FrameToApp) => {
    if (m.type === 'wheel')
      onWheel(m.deltaX, m.deltaY, m.ctrlKey || m.metaKey, m.clientX, m.clientY)
  }

  return (
    <>
      <div
        className="absolute flex items-center gap-2 text-ink-2"
        style={{ left: screen.frame.x, top: positions[0]!.y - fs(30), fontSize: fs(12) }}
      >
        {group.status === 'generating' && (
          <Loader2 className="animate-spin" style={{ width: fs(12), height: fs(12) }} />
        )}
        <span>
          {group.scope.kind === 'element' ? 'Element options' : 'Variants'} · “{group.prompt}”
        </span>
        <button
          className="text-ink-3 hover:text-ink"
          onClick={() =>
            group.status === 'generating'
              ? cancelGroup(group.id)
              : setStatus(screen.id, group.id, 'cancelled')
          }
          title="Dismiss"
        >
          <X style={{ width: fs(12), height: fs(12) }} />
        </button>
      </div>
      {positions.map((pos) => {
        const v = screen.variants.find((x) => x.id === pos.variantId)
        if (!v) return null
        return (
          <div
            key={v.id}
            className="absolute"
            style={{ left: pos.x, top: pos.y, width: pos.width }}
          >
            <div
              className="absolute flex w-full items-center justify-between"
              style={{ top: fs(-24), fontSize: fs(11) }}
            >
              <span className="truncate text-ink-2" title={v.rationale}>
                {v.label}
              </span>
              {v.status === 'ready' && (
                <button
                  className="flex items-center gap-1 rounded bg-brand px-2 text-white"
                  style={{ fontSize: fs(11), height: fs(18) }}
                  onClick={() => pick(screen.id, group.id, v.id)}
                >
                  <Check style={{ width: fs(10), height: fs(10) }} /> Pick
                </button>
              )}
            </div>
            <div className="bg-white shadow-lg" style={{ height: pos.height }}>
              {v.html ? (
                <ScreenFrame
                  frameId={`${screen.id}:${v.id}:alt`}
                  html={v.html}
                  tokens={tokens}
                  width={pos.width}
                  height={pos.height}
                  onMessage={onMsg}
                />
              ) : (
                <div
                  className="flex h-full items-center justify-center bg-panel-2 text-ink-3"
                  style={{ fontSize: fs(14) }}
                >
                  {v.status === 'error' ? `Failed: ${v.error}` : 'Generating…'}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </>
  )
}
