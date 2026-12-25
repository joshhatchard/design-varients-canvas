import type { DesignTokens, ElementId, Screen, Variant, VariantGroup } from '@shared/types'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { dismissGroup, moreLikeThis, regenerateGroup } from '../../state/generation'
import { ScreenFrame } from '../screens/ScreenFrame'
import type { FrameToApp } from '../screens/protocol'
import { groupFramePositions } from '../canvas/layout'
import { compareGroup, pickOption } from './actions'
import { forwardFrameKey } from './forwardKey'
import { cycleSlot, groupTitle, groupVariants, variantLetter } from './model'
import { useFlipSlot } from './useVariantKeys'

type WheelFn = (dx: number, dy: number, zoomGesture: boolean, cx: number, cy: number) => void
type Fs = (px: number) => number

/**
 * An open variant group on the canvas:
 * - flip in place: the option you flip to is drawn over the screen itself
 *   (the changed element outlined), with a bar above the screen to step
 *   through Original / A / B / C and use one;
 * - a strip of every option beside the screen (a row under it), each with
 *   Pick and More like this, plus Compare / Regenerate / Dismiss.
 * Number keys, arrows and Enter work too (useVariantKeys).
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
  onWheel: WheelFn
}) {
  const tokens = useProject((s) => s.project!.designSystem.tokens)
  const [slot, setSlot] = useFlipSlot(screen, group)
  const positions = groupFramePositions(screen, group)
  const options = groupVariants(screen, group)
  const shown = slot > 0 ? options[slot - 1] : undefined
  const fs: Fs = (px) => px / zoom
  const elementId = group.scope.kind === 'element' ? group.scope.elementId : null

  /** Wheel pans/zooms the canvas; keys pressed in the frame reach the app's shortcuts. */
  const wheelOnly = (m: FrameToApp) => {
    if (m.type === 'wheel')
      onWheel(m.deltaX, m.deltaY, m.ctrlKey || m.metaKey, m.clientX, m.clientY)
    else if (m.type === 'keydown') forwardFrameKey(m)
  }

  return (
    <>
      {/* Flip in place: the chosen option drawn over the screen. */}
      {shown?.html && (
        <div
          data-testid="variant-flip"
          className="absolute bg-white shadow-lg"
          style={{
            left: screen.frame.x,
            top: screen.frame.y,
            width: screen.frame.width,
            height: screen.frame.height,
            outline: `${fs(2)}px solid var(--color-brand)`,
          }}
        >
          <ScreenFrame
            frameId={`${screen.id}:${group.id}:flip`}
            html={shown.html}
            tokens={tokens}
            width={screen.frame.width}
            height={screen.frame.height}
            highlightId={elementId}
            streaming={shown.status === 'streaming'}
            onMessage={wheelOnly}
          />
        </div>
      )}
      <FlipBar
        screen={screen}
        group={group}
        options={options}
        slot={slot}
        setSlot={setSlot}
        fs={fs}
      />

      {/* Strip beside the screen: every option, side by side. */}
      <div
        data-testid="variant-strip-header"
        className="absolute flex items-center text-ink-2"
        style={{
          left: screen.frame.x,
          top: positions[0]!.y - fs(56),
          fontSize: fs(12),
          gap: fs(8),
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {group.status === 'generating' && (
          <Loader2 className="animate-spin" style={{ width: fs(12), height: fs(12) }} />
        )}
        <span className="max-w-[60ch] truncate">{groupTitle(group)}</span>
        <CanvasButton
          fs={fs}
          title="Compare side by side"
          onClick={() => compareGroup(screen, group)}
        >
          <Columns2 style={{ width: fs(12), height: fs(12) }} /> Compare
        </CanvasButton>
        <CanvasButton
          fs={fs}
          title="Run this request again"
          onClick={() => void regenerateGroup(screen.id, group.id)}
        >
          <RefreshCw style={{ width: fs(12), height: fs(12) }} /> Regenerate
        </CanvasButton>
        <CanvasButton
          fs={fs}
          title={group.status === 'generating' ? 'Stop' : 'Dismiss (kept in history)'}
          onClick={() => dismissGroup(screen.id, group.id)}
        >
          <X style={{ width: fs(12), height: fs(12) }} />
        </CanvasButton>
      </div>
      {positions.map((pos, i) => {
        const v = options.find((x) => x.id === pos.variantId)
        if (!v) return null
        const flipped = slot === i + 1
        return (
          <div
            key={v.id}
            data-testid="variant-card"
            className="absolute"
            style={{ left: pos.x, top: pos.y, width: pos.width }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div
              className="absolute flex w-full items-center justify-between"
              style={{ top: fs(-26), fontSize: fs(11), gap: fs(6) }}
            >
              <button
                className={cn(
                  'flex min-w-0 items-center truncate',
                  flipped ? 'text-brand' : 'text-ink-2',
                )}
                style={{ gap: fs(6) }}
                title={v.rationale ?? 'Show this option on the screen'}
                onClick={() => setSlot(i + 1)}
              >
                <span className="font-semibold">{variantLetter(i)}</span>
                <span className="truncate">{v.label}</span>
              </button>
              {v.status === 'ready' && (
                <span className="flex shrink-0 items-center" style={{ gap: fs(6) }}>
                  <CanvasButton
                    fs={fs}
                    title="More like this"
                    onClick={() => void moreLikeThis(screen.id, v.id)}
                  >
                    <Sparkles style={{ width: fs(10), height: fs(10) }} /> More like this
                  </CanvasButton>
                  <button
                    className="flex items-center rounded bg-brand text-white"
                    style={{
                      fontSize: fs(11),
                      height: fs(18),
                      padding: `0 ${fs(8)}px`,
                      gap: fs(4),
                    }}
                    title={`Pick (${i + 1})`}
                    onClick={() => pickOption(screen.id, group.id, v.id)}
                  >
                    <Check style={{ width: fs(10), height: fs(10) }} /> Pick
                  </button>
                </span>
              )}
            </div>
            <div
              className="bg-white shadow-lg"
              style={{
                height: pos.height,
                outline: flipped ? `${fs(2)}px solid var(--color-brand)` : undefined,
              }}
            >
              <OptionBody
                v={v}
                frameId={`${screen.id}:${v.id}:alt`}
                width={pos.width}
                height={pos.height}
                highlightId={elementId}
                tokens={tokens}
                fs={fs}
                onMessage={(m) => {
                  if (m.type === 'select') setSlot(i + 1)
                  else wheelOnly(m)
                }}
              />
            </div>
          </div>
        )
      })}
    </>
  )
}

function OptionBody(props: {
  v: Variant
  frameId: string
  width: number
  height: number
  highlightId: ElementId | null
  tokens: DesignTokens
  fs: Fs
  onMessage: (m: FrameToApp) => void
}) {
  const { v, fs } = props
  if (v.html)
    return (
      <ScreenFrame
        frameId={props.frameId}
        html={v.html}
        tokens={props.tokens}
        width={props.width}
        height={props.height}
        highlightId={props.highlightId}
        streaming={v.status === 'streaming'}
        onMessage={props.onMessage}
      />
    )
  return (
    <div
      className="flex h-full items-center justify-center bg-panel-2 text-ink-3"
      style={{ fontSize: fs(14) }}
    >
      {v.status === 'error' ? `Failed: ${v.error}` : 'Generating…'}
    </div>
  )
}

/** Bar above the screen: step through Original / A / B / C, use the one shown. */
function FlipBar({
  screen,
  group,
  options,
  slot,
  setSlot,
  fs,
}: {
  screen: Screen
  group: VariantGroup
  options: Variant[]
  slot: number
  setSlot: (s: number) => void
  fs: Fs
}) {
  const n = group.variantIds.length
  const shown = slot > 0 ? options[slot - 1] : undefined
  const chip: CSSProperties = { height: fs(20), padding: `0 ${fs(7)}px`, borderRadius: fs(4) }
  return (
    <div
      data-testid="flip-bar"
      className="absolute flex items-center justify-end text-ink-2"
      style={{
        left: screen.frame.x,
        width: screen.frame.width,
        top: screen.frame.y - fs(52),
        fontSize: fs(11),
        gap: fs(4),
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="text-ink-3" style={{ marginRight: fs(6) }}>
        ← → to flip · 1–{n} to pick
      </span>
      <IconStep fs={fs} title="Previous option" onClick={() => setSlot(cycleSlot(slot, n, -1))}>
        <ChevronLeft style={{ width: fs(12), height: fs(12) }} />
      </IconStep>
      {screen.currentVariantId && (
        <button
          className={slot === 0 ? 'bg-brand text-white' : 'bg-panel hover:bg-panel-hover'}
          style={chip}
          aria-pressed={slot === 0}
          onClick={() => setSlot(0)}
        >
          Original
        </button>
      )}
      {options.map((v, i) => (
        <button
          key={v.id}
          className={cn(
            slot === i + 1 ? 'bg-brand text-white' : 'bg-panel hover:bg-panel-hover',
            v.status === 'error' && 'line-through opacity-60',
          )}
          style={chip}
          title={v.status === 'error' ? `Failed: ${v.error}` : v.label}
          aria-pressed={slot === i + 1}
          disabled={!v.html}
          onClick={() => setSlot(i + 1)}
        >
          {v.status === 'pending' || v.status === 'streaming' ? (
            <Loader2 className="inline animate-spin" style={{ width: fs(10), height: fs(10) }} />
          ) : (
            variantLetter(i)
          )}
        </button>
      ))}
      <IconStep fs={fs} title="Next option" onClick={() => setSlot(cycleSlot(slot, n, 1))}>
        <ChevronRight style={{ width: fs(12), height: fs(12) }} />
      </IconStep>
      {shown?.status === 'ready' && (
        <button
          className="flex items-center rounded bg-brand text-white"
          style={{ height: fs(20), padding: `0 ${fs(8)}px`, gap: fs(4), marginLeft: fs(4) }}
          onClick={() => pickOption(screen.id, group.id, shown.id)}
        >
          <Check style={{ width: fs(10), height: fs(10) }} /> Use {variantLetter(slot - 1)}
        </button>
      )}
    </div>
  )
}

function IconStep({
  fs,
  title,
  onClick,
  children,
}: {
  fs: Fs
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      className="flex items-center justify-center rounded text-ink-2 hover:bg-panel-hover hover:text-ink"
      style={{ width: fs(20), height: fs(20) }}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function CanvasButton({
  fs,
  title,
  onClick,
  children,
}: {
  fs: Fs
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      className="flex items-center rounded text-ink-2 hover:bg-panel-hover hover:text-ink"
      style={{ height: fs(18), padding: `0 ${fs(6)}px`, gap: fs(4) }}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
