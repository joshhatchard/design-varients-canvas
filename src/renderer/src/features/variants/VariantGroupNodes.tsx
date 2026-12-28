import {
  isMicroflow,
  type DesignTokens,
  type ElementId,
  type Screen,
  type Variant,
  type VariantGroup,
  type VariantId,
} from '@shared/types'
import {
  Blend,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { currentVariant, useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { dismissGroup, moreLikeThis, regenerateGroup, retryVariant } from '../../state/generation'
import { ScreenFrame } from '../screens/ScreenFrame'
import { PrototypeFrame } from '../screens/PrototypeFrame'
import type { FrameToApp } from '../screens/protocol'
import {
  contentKey,
  screenDisplayHeight,
  useContentHeights,
  variantDisplayHeight,
} from '../screens/frame-heights'
import { compareGroup, mixGroup, pickOption } from './actions'
import { forwardFrameKey } from './forwardKey'
import { pasteFromClipboard } from '../canvas/paste-image'
import { elementCardPositions, pageCardPositions } from './layout'
import { labelUnit } from '../canvas/layout'
import { cycleSlot, elementName, groupVariants, variantLetter } from './model'
import { streamStage } from './differences'
import { LetterChip } from './parts'
import { useDifferences } from './useDifferences'
import { useFlipSlot } from './useVariantKeys'

type WheelFn = (dx: number, dy: number, zoomGesture: boolean, cx: number, cy: number) => void
type Fs = (px: number) => number

/**
 * An open variant group on the canvas (Figma frames 3.2 and 3.4):
 * - page variants sit in a row under the screen;
 * - element options sit in a column to the right of the screen, each a
 *   cropped preview of just that element, joined to it by dashed lines, with
 *   Accept / Regenerate / Compare under it;
 * - either way, the option you flip to is drawn over the screen itself, with
 *   a bar above the screen to step through Original / A / B / C.
 * Number keys, arrows and Enter work too (useVariantKeys).
 *
 * For a microflow ("Try 3 ways"), every option frame is live: an option with a
 * prototype script plays as a working mini prototype (PrototypeFrame), one
 * without runs the declarative vocabulary; each card says in one line how it
 * feels. The bottom tray stays away for microflow groups (VariantTray), so the
 * captions under the cards stay clear.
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
  const options = groupVariants(screen, group)
  const fs: Fs = (px) => px / zoom
  const shown = slot > 0 ? options[slot - 1] : undefined
  const elementId = group.scope.kind === 'element' ? group.scope.elementId : null
  const diffs = useDifferences(options, elementId)
  // Pages grow past the device height; re-lay out when a frame reports its height.
  useContentHeights()
  const flipHeight = shown
    ? Math.max(
        screenDisplayHeight(screen),
        variantDisplayHeight(shown.id, screen.frame.width, screen.frame.height),
      )
    : screen.frame.height

  /** Wheel pans/zooms the canvas; keys pressed in a frame reach the app's shortcuts. */
  const passThrough = (m: FrameToApp) => {
    if (m.type === 'wheel')
      onWheel(m.deltaX, m.deltaY, m.ctrlKey || m.metaKey, m.clientX, m.clientY)
    else if (m.type === 'keydown') forwardFrameKey(m)
    else if (m.type === 'paste') pasteFromClipboard(m.image)
  }

  const shared: SharedProps = {
    screen,
    group,
    options,
    slot,
    setSlot,
    fs,
    tokens,
    passThrough,
    elementId,
    diffs,
  }

  return (
    <>
      {shown?.html && (
        <div
          data-testid="variant-flip"
          className="absolute bg-[var(--dv-page-bg,white)] shadow-[var(--shadow-frame)]"
          style={{
            left: screen.frame.x,
            top: screen.frame.y,
            width: screen.frame.width,
            height: flipHeight,
            outline: `${fs(1)}px solid var(--color-brand)`,
          }}
        >
          {isMicroflow(screen) && shown.status === 'ready' && shown.script ? (
            <PrototypeFrame
              frameId={`${screen.id}:${group.id}:flip`}
              html={shown.html}
              script={shown.script}
              tokens={tokens}
              width={screen.frame.width}
              height={flipHeight}
              viewportHeight={screen.frame.height}
              measureKey={contentKey(shown.id, screen.frame.width)}
              zoom={zoom}
              onMessage={passThrough}
            />
          ) : (
            <ScreenFrame
              frameId={`${screen.id}:${group.id}:flip`}
              html={shown.html}
              tokens={tokens}
              width={screen.frame.width}
              height={flipHeight}
              viewportHeight={screen.frame.height}
              measureKey={contentKey(shown.id, screen.frame.width)}
              highlightId={elementId}
              streaming={shown.status === 'streaming'}
              interactive={isMicroflow(screen) && shown.status === 'ready'}
              zoom={zoom}
              onMessage={passThrough}
            />
          )}
        </div>
      )}
      <FlipBar {...shared} />
      {isMicroflow(screen) &&
        (elementId ? <ElementOptions {...shared} /> : <PageStrip {...shared} />)}
    </>
  )
}

interface SharedProps {
  screen: Screen
  group: VariantGroup
  options: Variant[]
  slot: number
  setSlot: (s: number) => void
  fs: Fs
  tokens: DesignTokens
  passThrough: (m: FrameToApp) => void
  elementId: ElementId | null
  /** What sets each option apart, from differences.ts ('' when nothing to say yet). */
  diffs: string[]
}

/** Page variants: a row under the screen. Hover a card for More like this / Pick. */
function PageStrip({
  screen,
  group,
  options,
  slot,
  setSlot,
  fs: zoomFs,
  tokens,
  passThrough,
  diffs,
}: SharedProps) {
  const positions = pageCardPositions(screen, group)
  // Labels in the gap under the page keep their size on screen, but shrink with
  // the canvas when zoomed far out so they never cover the page above.
  const fs: Fs = (px) => px * labelUnit(1 / zoomFs(1))
  const kept = !!screen.currentVariantId
  const flow = isMicroflow(screen)
  const showLabels = useFrameLabels()
  const last = positions[positions.length - 1]!
  return (
    <>
      <div
        data-testid="variant-strip-header"
        className="absolute flex items-center overflow-hidden whitespace-nowrap"
        style={{
          left: screen.frame.x,
          top: positions[0]!.y - fs(58),
          maxWidth: last.x + last.width - screen.frame.x,
          fontSize: fs(12),
          gap: fs(8),
          height: fs(20),
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="shrink-0 text-ink">{screen.name}</span>
        <span className="min-w-0 truncate text-ink-3">
          {flow
            ? `${options.length} ways · play each one, pick one`
            : `${options.length} variants · ${kept ? 'pick one to replace the page' : 'not kept yet'}`}
        </span>
        {group.status === 'generating' && (
          <Loader2
            className="shrink-0 animate-spin text-ink-3"
            style={{ width: fs(12), height: fs(12) }}
          />
        )}
        <GroupActions screen={screen} group={group} fs={fs} />
      </div>
      {positions.map((pos, i) => {
        const v = options.find((x) => x.id === pos.variantId)
        if (!v) return null
        const flipped = slot === i + 1
        return (
          <div
            key={v.id}
            data-testid="variant-card"
            className="group/card absolute"
            style={{ left: pos.x, top: pos.y, width: pos.width }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Letter chip + name first; the hover actions take only the room they need
                (icon-only More like this for a microflow's narrow cards). */}
            <div
              data-testid="variant-card-label"
              className="absolute flex w-full items-center justify-between"
              style={{ top: fs(-28), height: fs(20), fontSize: fs(12), gap: fs(6) }}
            >
              <button
                className="flex min-w-0 flex-1 items-center text-left"
                style={{ gap: fs(8) }}
                title={
                  v.rationale ? `${v.label}: ${v.rationale}` : 'Show this option on the screen'
                }
                onClick={() => setSlot(i + 1)}
              >
                <LetterChip letter={variantLetter(i)} active={flipped} px={fs} />
                {showLabels && (
                  <span
                    className={cn(
                      'min-w-0 truncate whitespace-nowrap',
                      flipped ? 'text-ink' : 'text-ink-2',
                    )}
                    style={{ minWidth: Math.min(fs(64), pos.width / 3) }}
                  >
                    {v.label}
                  </span>
                )}
                {/* A way's caption sits under its frame; the diff would only repeat it. */}
                <StageOrDiff v={v} diff={flow ? undefined : diffs[i]} fs={fs} />
              </button>
              {v.status === 'ready' && (
                <span
                  className="flex shrink-0 items-center opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100"
                  style={{ gap: fs(4) }}
                >
                  <CanvasButton
                    fs={fs}
                    tone="ai"
                    title="More like this"
                    onClick={() => void moreLikeThis(screen.id, v.id)}
                  >
                    <Sparkles style={{ width: fs(11), height: fs(11) }} />
                    {!flow && ' More like this'}
                  </CanvasButton>
                  <CanvasButton
                    fs={fs}
                    tone="primary"
                    title={`Pick (${i + 1})`}
                    onClick={() => pickOption(screen.id, group.id, v.id)}
                  >
                    <Check style={{ width: fs(11), height: fs(11) }} /> Pick
                  </CanvasButton>
                </span>
              )}
            </div>
            <div
              className="bg-[var(--dv-page-bg,white)] shadow-[var(--shadow-frame)]"
              style={{
                height: pos.height,
                outline: flipped ? `${zoomFs(1)}px solid var(--color-brand)` : undefined,
              }}
            >
              {v.html && flow && v.status === 'ready' && v.script ? (
                <PrototypeFrame
                  frameId={`${screen.id}:${v.id}:alt`}
                  html={v.html}
                  script={v.script}
                  tokens={tokens}
                  width={pos.width}
                  height={pos.height}
                  viewportHeight={screen.frame.height}
                  measureKey={contentKey(v.id, pos.width)}
                  zoom={1 / zoomFs(1)}
                  onMessage={passThrough}
                />
              ) : v.html ? (
                <ScreenFrame
                  frameId={`${screen.id}:${v.id}:alt`}
                  html={v.html}
                  tokens={tokens}
                  width={pos.width}
                  height={pos.height}
                  viewportHeight={screen.frame.height}
                  measureKey={contentKey(v.id, pos.width)}
                  streaming={v.status === 'streaming'}
                  showOutlines={false}
                  interactive={flow && v.status === 'ready'}
                  onMessage={(m) => {
                    if (m.type === 'select') setSlot(i + 1)
                    else passThrough(m)
                  }}
                />
              ) : (
                <Placeholder v={v} fs={fs} />
              )}
            </div>
            {flow && v.rationale && (
              <p
                data-testid="way-rationale"
                className="absolute inset-x-0 text-ink-2"
                style={{ top: pos.height + fs(8), fontSize: fs(12), lineHeight: 1.4 }}
              >
                {v.rationale}
              </p>
            )}
          </div>
        )
      })}
    </>
  )
}

/** Settings > Canvas: show variant names above option frames (letters and buttons stay). */
function useFrameLabels(): boolean {
  return useSettings((s) => s.settings.canvas?.showFrameLabels ?? true)
}

/** Element options: a column of cropped previews to the right, joined by dashed lines. */
function ElementOptions({
  screen,
  group,
  options,
  slot,
  setSlot,
  fs,
  tokens,
  passThrough,
  elementId,
  diffs,
}: SharedProps) {
  const [heights, setHeights] = useState<Partial<Record<VariantId, number>>>({})
  const [anchorY, setAnchorY] = useState<number | null>(null)
  const showLabels = useFrameLabels()
  const chromeTop = fs(32)
  const chromeBottom = fs(48)
  const positions = elementCardPositions(screen, group, heights, chromeTop + chromeBottom)
  const name = elementName(currentVariant(screen)?.html ?? options[0]?.html ?? '', elementId!)
  const fromX = screen.frame.x + screen.frame.width
  const fromY = screen.frame.y + (anchorY ?? Math.min(200, screen.frame.height / 2))

  const onBox = (id: VariantId, box: { y: number; height: number }) => {
    setHeights((h) => (h[id] === box.height ? h : { ...h, [id]: box.height }))
    setAnchorY((a) => a ?? Math.min(box.y + box.height / 2, screen.frame.height - 1))
  }

  const last = positions[positions.length - 1]
  const svgTop = Math.min(fromY, positions[0]?.y ?? fromY)
  const svgBottom = Math.max(fromY, last ? last.y + last.height : fromY)

  return (
    <>
      <svg
        aria-hidden
        data-testid="element-connectors"
        className="pointer-events-none absolute overflow-visible"
        style={{
          left: fromX,
          top: svgTop,
          width: Math.max(1, (positions[0]?.x ?? fromX) - fromX),
          height: Math.max(1, svgBottom - svgTop),
        }}
      >
        {positions.map((p) => {
          const y1 = fromY - svgTop
          const x2 = p.x - fromX
          const y2 = p.y + Math.min(p.height, 600) / 2 - svgTop
          return (
            <path
              key={p.variantId}
              d={`M 0 ${y1} C ${x2 / 2} ${y1}, ${x2 / 2} ${y2}, ${x2} ${y2}`}
              fill="none"
              stroke="var(--color-brand)"
              strokeWidth={fs(1.5)}
              strokeDasharray={`${fs(6)} ${fs(4)}`}
              opacity={0.8}
            />
          )
        })}
      </svg>
      {positions.map((pos, i) => {
        const v = options.find((x) => x.id === pos.variantId)
        if (!v) return null
        const flipped = slot === i + 1
        const letter = variantLetter(i)
        return (
          <div
            key={v.id}
            data-testid="variant-card"
            className="absolute"
            style={{ left: pos.x, top: pos.y, width: pos.width }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              className="absolute flex max-w-full items-center text-left"
              style={{ top: -chromeTop + fs(6), height: fs(20), fontSize: fs(12), gap: fs(8) }}
              title={v.rationale ?? 'Show this option on the screen'}
              onClick={() => setSlot(i + 1)}
            >
              <LetterChip letter={letter} active={flipped} px={fs} />
              {showLabels && (
                <span className="shrink-0 text-ink">
                  {name} · {letter}
                </span>
              )}
              {showLabels && v.status === 'ready' && (
                <span className="shrink-0 text-ink-2">{v.label}</span>
              )}
              <StageOrDiff v={v} diff={diffs[i]} fs={fs} />
            </button>
            <div
              className="overflow-hidden bg-[var(--dv-page-bg,white)] shadow-[var(--shadow-frame)]"
              style={{
                height: pos.height,
                outline: flipped ? `${fs(1)}px solid var(--color-brand)` : undefined,
              }}
            >
              {v.html ? (
                <OptionCrop
                  v={v}
                  screen={screen}
                  elementId={elementId!}
                  tokens={tokens}
                  onBox={(box) => onBox(v.id, box)}
                  onMessage={(m) => {
                    if (m.type === 'select') setSlot(i + 1)
                    else passThrough(m)
                  }}
                />
              ) : (
                <Placeholder v={v} fs={fs} />
              )}
            </div>
            <div
              className="absolute flex items-center"
              style={{ top: pos.height + fs(10), gap: fs(4) }}
            >
              {v.status === 'ready' && (
                <CanvasButton
                  fs={fs}
                  tone="primary"
                  title={`Accept (${i + 1})`}
                  onClick={() => pickOption(screen.id, group.id, v.id)}
                >
                  <Check style={{ width: fs(12), height: fs(12) }} /> Accept
                </CanvasButton>
              )}
              <CanvasButton
                fs={fs}
                title="Make this option again"
                disabled={group.status === 'generating'}
                onClick={() => void retryVariant(screen.id, group.id, v.id)}
              >
                <RefreshCw style={{ width: fs(12), height: fs(12) }} /> Regenerate
              </CanvasButton>
              <CanvasButton fs={fs} title="Compare" onClick={() => compareGroup(screen, group)}>
                <Columns2 style={{ width: fs(12), height: fs(12) }} /> Compare
              </CanvasButton>
              {v.status === 'ready' && (
                <CanvasButton
                  fs={fs}
                  tone="ai"
                  title="More like this"
                  onClick={() => void moreLikeThis(screen.id, v.id)}
                >
                  <Sparkles style={{ width: fs(12), height: fs(12) }} /> More like this
                </CanvasButton>
              )}
              {i === 0 && <GroupActions screen={screen} group={group} fs={fs} noCompare />}
            </div>
          </div>
        )
      })}
    </>
  )
}

/**
 * One element option, cropped to just that element: the option's whole screen
 * renders at full height inside, shifted up so the element sits at the top.
 * The element's box comes from the frame (it is tracked as the highlight).
 */
function OptionCrop({
  v,
  screen,
  elementId,
  tokens,
  onBox,
  onMessage,
}: {
  v: Variant
  screen: Screen
  elementId: ElementId
  tokens: DesignTokens
  onBox: (box: { y: number; height: number }) => void
  onMessage: (m: FrameToApp) => void
}) {
  const [contentHeight, setContentHeight] = useState(screen.frame.height)
  const [top, setTop] = useState<number | null>(null)
  return (
    <div
      data-testid="element-crop"
      className="relative"
      style={{ transform: `translateY(${-(top ?? 0)}px)`, opacity: top === null ? 0 : 1 }}
    >
      <ScreenFrame
        frameId={`${screen.id}:${v.id}:crop`}
        html={v.html}
        tokens={tokens}
        width={screen.frame.width}
        height={Math.max(screen.frame.height, contentHeight)}
        highlightId={elementId}
        showOutlines={false}
        streaming={v.status === 'streaming'}
        onMessage={(m) => {
          if (m.type === 'ready' || m.type === 'resize') setContentHeight(m.contentHeight)
          if (m.type === 'boxes') {
            const box = m.boxes[elementId]
            if (box) {
              setTop(box.y)
              onBox({ y: box.y, height: Math.max(40, box.height) })
            }
          }
          onMessage(m)
        }}
      />
    </div>
  )
}

/**
 * After the label: while an option streams, an AI badge with its stage and
 * rough progress (Figma 4.3); once ready, what sets it apart from the others.
 */
function StageOrDiff({ v, diff, fs }: { v: Variant; diff?: string; fs: Fs }) {
  const stage = streamStage(v)
  if (stage)
    return (
      <span
        data-testid="stream-stage"
        className="flex shrink-0 items-center bg-violet-500/15 text-violet-700 dark:text-violet-300"
        style={{ height: fs(18), padding: `0 ${fs(6)}px`, borderRadius: fs(4), gap: fs(6) }}
      >
        {stage.label}
        {stage.percent > 0 && <span className="opacity-70">{stage.percent}%</span>}
      </span>
    )
  if (!diff) return null
  return (
    <span data-testid="variant-diff" className="truncate text-ink-3" title={diff}>
      {diff}
    </span>
  )
}

function Placeholder({ v, fs }: { v: Variant; fs: Fs }) {
  return (
    <div
      className={cn(
        'flex h-full min-h-full items-center justify-center bg-panel-2 text-ink-3',
        v.status !== 'error' && 'ai-shimmer',
      )}
      style={{ fontSize: fs(13) }}
    >
      {v.status === 'error' ? `Failed: ${v.error}` : 'Generating…'}
    </div>
  )
}

/** Compare / Regenerate all / Dismiss for the whole group. */
function GroupActions({
  screen,
  group,
  fs,
  noCompare,
}: {
  screen: Screen
  group: VariantGroup
  fs: Fs
  noCompare?: boolean
}) {
  const icon = { width: fs(12), height: fs(12) }
  return (
    <span className="flex shrink-0 items-center" style={{ gap: fs(2), marginLeft: fs(6) }}>
      {group.scope.kind === 'screen' && (
        <CanvasButton
          fs={fs}
          title="Mix: build a page from sections of these options"
          onClick={() => mixGroup(screen, group)}
        >
          <Blend style={icon} />
        </CanvasButton>
      )}
      {!noCompare && (
        <CanvasButton
          fs={fs}
          title="Compare side by side"
          onClick={() => compareGroup(screen, group)}
        >
          <Columns2 style={icon} />
        </CanvasButton>
      )}
      <CanvasButton
        fs={fs}
        title="Regenerate all"
        onClick={() => void regenerateGroup(screen.id, group.id)}
      >
        <RefreshCw style={icon} />
      </CanvasButton>
      <CanvasButton
        fs={fs}
        title={group.status === 'generating' ? 'Stop' : 'Dismiss (kept in history)'}
        onClick={() => dismissGroup(screen.id, group.id)}
      >
        <X style={icon} />
      </CanvasButton>
    </span>
  )
}

/** Bar above the screen: step through Original / A / B / C, use the one shown. */
function FlipBar({ screen, group, options, slot, setSlot, fs }: SharedProps) {
  const n = group.variantIds.length
  const shown = slot > 0 ? options[slot - 1] : undefined
  const chip: CSSProperties = {
    height: fs(20),
    padding: `0 ${fs(7)}px`,
    borderRadius: fs(4),
    flexShrink: 0,
  }
  // The hint only fits when the frame is wide on screen (it's 18% zoom in no time).
  const roomy = screen.frame.width / fs(1) >= 560
  return (
    <div
      data-testid="flip-bar"
      className="absolute flex items-center justify-end whitespace-nowrap text-ink-2"
      style={{
        left: screen.frame.x,
        width: screen.frame.width,
        top: screen.frame.y - fs(52),
        fontSize: fs(11),
        gap: fs(4),
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {roomy && (
        <span className="min-w-0 truncate text-ink-3" style={{ marginRight: fs(6) }}>
          ← → to flip · 1–{n} to pick
        </span>
      )}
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
          className="flex shrink-0 items-center rounded bg-brand text-white hover:bg-brand/90"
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
      className="flex shrink-0 items-center justify-center rounded text-ink-2 hover:bg-panel-hover hover:text-ink"
      style={{ width: fs(20), height: fs(20) }}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** Canvas-space button that stays the same size on screen at any zoom. */
function CanvasButton({
  fs,
  title,
  onClick,
  children,
  tone = 'ghost',
  disabled,
}: {
  fs: Fs
  title: string
  onClick: () => void
  children: ReactNode
  tone?: 'ghost' | 'primary' | 'ai'
  disabled?: boolean
}) {
  return (
    <button
      className={cn(
        'flex items-center whitespace-nowrap disabled:opacity-40',
        tone === 'primary' && 'bg-brand text-white hover:bg-brand/90',
        tone === 'ai' &&
          'bg-violet-500/15 text-violet-700 hover:bg-violet-500/25 dark:text-violet-300',
        tone === 'ghost' && 'text-ink-2 hover:bg-panel-hover hover:text-ink',
      )}
      style={{
        height: fs(24),
        padding: `0 ${fs(8)}px`,
        gap: fs(6),
        borderRadius: fs(6),
        fontSize: fs(12),
      }}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
