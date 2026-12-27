import { screenFromScreenshot } from '@shared/ai/engine'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import type { AIImageInput, ScreenId } from '@shared/types'
import { emit } from '../../lib/event-bus'
import { runAI } from '../../state/ai-runner'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { devicePatch } from '../screens/device'
import { fitImage } from './attachments'

/**
 * Screenshot → editable screen. Imports make one independent frame rather
 * than automatically making alternatives. The frame is sized to the device
 * the model recognised (phone, tablet, desktop).
 */

export interface ScreenshotRun {
  screenId: ScreenId
  ready: number
  /** Why nothing was built, when the run failed. */
  error?: string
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
  // Before the frame exists, so Stop can't slip in between it and the run.
  const images = await Promise.all(args.images.map(fitImage))
  args.signal.throwIfAborted()
  const store = useProject.getState()
  const name = args.name?.trim() || 'Imported screen'
  const screenId = store.addScreen({ name, device: useSettings.getState().settings.defaultDevice })
  args.onScreen?.(screenId)
  emit({ type: 'canvas/focus-screen', screenId })
  const project = () => useProject.getState().project!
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
  let error: string | undefined
  const results = await screenFromScreenshot({
    runner: runAI,
    project: project(),
    images,
    name,
    request: args.request,
    count: 1,
    signal: args.signal,
    onProgress: ({ partial }) => {
      if (args.signal.aborted || !partial) return
      size(partial.device)
    },
  })
  results.forEach((r) => {
    if (r instanceof Error) {
      error = r.message
      return
    }
    size(r.device)
    useProject.getState().commitVariant(screenId, {
      label: r.name ?? 'Imported screenshot',
      html: normalizeScreenHtml(r.html),
      rationale: r.rationale,
      source: { kind: 'import' },
    })
    ready++
  })
  return { screenId, ready, error }
}

/** "Turn this into a screen", "recreate this", "/screenshot" with an image attached. */
const SCREENSHOT_REQUEST =
  /\b(turn|convert|make|rebuild|recreate|copy|clone|import|build)\b.{0,30}\b(this|these|it|screenshot|image|picture)\b.{0,30}\b(screen|page|design|editable)\b|\b(recreate|rebuild|clone|copy) (this|these|it)\b/i

export function isScreenshotRequest(text: string): boolean {
  return SCREENSHOT_REQUEST.test(text)
}
