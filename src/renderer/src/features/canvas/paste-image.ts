import { normalizeScreenHtml } from '@shared/html/element-ids'
import { emit } from '../../lib/event-bus'
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_SIDE,
  isSupportedImageType,
  readFileAsDataUrl,
} from '../chat/attachments'
import { useProject } from '../../state/project-store'
import { detectShortcutOS } from '../../components/ui/shortcut-format'
import { resolveShortcutWithOverrides } from '../settings/shortcuts'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { createFrame } from './edit-actions'
import { perform } from './shortcut-actions'
import type { ShortcutAction } from './shortcuts'

/** Frame width limits for a pasted image, in canvas px. */
const MIN_WIDTH = 200
const MAX_WIDTH = 800
/** Images up to this size are saved as they are unless they need scaling down. */
const SMALL_BYTES = 500 * 1024

const fail = (message: string) => emit({ type: 'toast', level: 'error', message })

/** What ⌘V / Ctrl+V is bound to now: Paste, another command, or nothing (Paste was moved). */
export function pasteChordAction(): ShortcutAction | null {
  const mac = detectShortcutOS() === 'mac'
  const chord = { key: 'v', code: 'KeyV', metaKey: mac, ctrlKey: !mac }
  return resolveShortcutWithOverrides(
    { ...chord, shiftKey: false, altKey: false },
    useSettings.getState().settings.shortcuts,
  )
}

/**
 * A paste on the canvas or in a screen frame: an image becomes a new frame,
 * otherwise the copied element is pasted. Returns true when it was used.
 */
export function pasteFromClipboard(image: Blob | null | undefined): boolean {
  if (useUI.getState().route.name !== 'project') return false
  const bound = pasteChordAction()
  if (bound && bound.type !== 'paste') return false
  if (image) {
    void pasteImage(image).catch(() => fail('Couldn’t paste that image'))
    return true
  }
  // With Paste moved to other keys, this chord no longer pastes elements.
  return !!bound && perform(bound)
}

/** Bytes in a data URL, from its length (no regex over megabytes). */
const urlBytes = (url: string) => ((url.length - url.indexOf(',') - 1) * 3) / 4

/**
 * The data URL to save. The image lives inside the project and is copied with
 * every edit, so it is kept no larger than 2x its frame and compressed: WebP
 * keeps transparency, and a browser that can't write it gives PNG, which only
 * gets under the limit by shrinking. Null when nothing fits.
 */
async function encodeImage(file: Blob, bitmap: ImageBitmap, side: number): Promise<string | null> {
  let scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const untouched = scale === 1 && file.size <= MAX_IMAGE_BYTES
  if (untouched && file.size <= SMALL_BYTES) return readFileAsDataUrl(file)
  for (let attempt = 0; attempt < 6; attempt++, scale *= 0.75) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(bitmap.width * scale))
    canvas.height = Math.max(1, Math.floor(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/webp', 0.9)
    // Re-encoding can grow an already compressed file; then keep the file.
    if (attempt === 0 && untouched && urlBytes(url) >= file.size) return readFileAsDataUrl(file)
    if (urlBytes(url) <= MAX_IMAGE_BYTES) return url
  }
  return null
}

/** A pasted image: a new frame in its shape, holding it, selected and in view. */
async function pasteImage(file: Blob): Promise<void> {
  const projectId = useProject.getState().project?.id
  const bitmap = isSupportedImageType(file.type)
    ? await createImageBitmap(file).catch(() => null)
    : null
  if (!bitmap) return fail('Only PNG, JPEG or WebP images can be pasted')
  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, bitmap.width))
  const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width))

  const url = await encodeImage(file, bitmap, Math.min(MAX_IMAGE_SIDE, Math.max(width, height) * 2))
  if (!url) return fail('That image is too large to paste')
  // Another project was opened while the image was processing.
  if (useProject.getState().project?.id !== projectId) return

  const html = normalizeScreenHtml(
    `<main class="min-h-screen bg-background"><img src="${url}" alt="Pasted image" class="block h-auto w-full"></main>`,
  )
  const id = createFrame(undefined, { width, height }, html)
  if (id) emit({ type: 'canvas/focus-screen', screenId: id })
}
