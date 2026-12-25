import { screenFromScreenshot } from '@shared/ai/engine'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import type { AIImageInput, ScreenId, VariantGroupId } from '@shared/types'
import { emit } from '../../lib/event-bus'
import { runAI } from '../../state/ai-runner'
import { getVariantCount } from '../../state/generation'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { devicePatch } from '../screens/device'

/**
 * Screenshot → editable screen. A new screen gets a variant group with up to
 * three versions from engine.screenFromScreenshot: a close copy, one restyled
 * in the design system, and one with an improved layout. The frame is sized
 * to the device the model recognised (phone, tablet, desktop).
 *
 * TODO(variants workstream): this mirrors generation.ts runGroup; it could
 * move there as generateFromScreenshot.
 */

export const SCREENSHOT_LABELS = ['Close copy', 'In your design system', 'Improved layout']

export interface ScreenshotRun {
  screenId: ScreenId
  groupId: VariantGroupId
  ready: number
}

export async function importScreenshot(args: {
  images: AIImageInput[]
  name?: string
  request?: string
  signal: AbortSignal
  /** Called as soon as the screen exists (for focus and Stop bookkeeping). */
  onScreen?: (id: ScreenId) => void
}): Promise<ScreenshotRun> {
  if (!args.images.length) throw new Error('Paste or attach a screenshot first')
  const store = useProject.getState()
  const name = args.name?.trim() || 'Imported screen'
  const count = Math.min(SCREENSHOT_LABELS.length, getVariantCount())
  const screenId = store.addScreen({ name, device: useSettings.getState().settings.defaultDevice })
  args.onScreen?.(screenId)
  emit({ type: 'canvas/focus-screen', screenId })
  const prompt = args.request?.trim()
    ? `From a screenshot: ${args.request.trim()}`
    : 'From a screenshot'
  const { groupId, variantIds } = store.startVariantGroup({
    screenId,
    scope: { kind: 'screen' },
    prompt,
    count,
    source: () => ({ kind: 'import' }),
  })
  emit({ type: 'canvas/focus-group', screenId, groupId })

  const project = () => useProject.getState().project!
  const update = (i: number, patch: Parameters<typeof store.updateVariant>[2]) =>
    useProject.getState().updateVariant(screenId, variantIds[i]!, patch)
  let sized = false
  const size = (device: Parameters<typeof devicePatch>[1] | undefined) => {
    if (sized || !device) return
    const screen = project().screens.find((s) => s.id === screenId)
    if (!screen) return
    sized = true
    if (screen.device !== device)
      useProject.getState().updateScreen(screenId, devicePatch(screen, device))
  }

  let ready = 0
  try {
    const results = await screenFromScreenshot({
      runner: runAI,
      project: project(),
      images: args.images,
      name,
      request: args.request,
      count,
      signal: args.signal,
      onProgress: ({ index, partial }) => {
        if (args.signal.aborted || !partial) return
        size(partial.device)
        if (partial.html)
          update(index, {
            status: 'streaming',
            html: partial.html,
            label: SCREENSHOT_LABELS[index] ?? partial.name ?? `Version ${index + 1}`,
          })
      },
    })
    results.forEach((r, i) => {
      if (r instanceof Error) return update(i, { status: 'error', error: r.message })
      size(r.device)
      update(i, {
        status: 'ready',
        html: normalizeScreenHtml(r.html),
        label: SCREENSHOT_LABELS[i] ?? r.name ?? `Version ${i + 1}`,
        rationale: r.rationale,
      })
      ready++
    })
    useProject.getState().setGroupStatus(screenId, groupId, ready ? 'open' : 'error')
  } catch (e) {
    const aborted = args.signal.aborted
    const screen = project().screens.find((s) => s.id === screenId)
    variantIds.forEach((id, i) => {
      const v = screen?.variants.find((x) => x.id === id)
      if (v && v.status !== 'ready')
        update(i, { status: 'error', error: aborted ? 'Cancelled' : String(e) })
    })
    useProject.getState().setGroupStatus(screenId, groupId, aborted ? 'cancelled' : 'error')
    throw e
  }
  return { screenId, groupId, ready }
}

/** "Turn this into a screen", "recreate this", "/screenshot" with an image attached. */
const SCREENSHOT_REQUEST =
  /\b(turn|convert|make|rebuild|recreate|copy|clone|import|build)\b.{0,30}\b(this|these|it|screenshot|image|picture)\b.{0,30}\b(screen|page|design|editable)\b|\b(recreate|rebuild|clone|copy) (this|these|it)\b/i

export function isScreenshotRequest(text: string): boolean {
  return SCREENSHOT_REQUEST.test(text)
}
