import { normalizeScreenHtml } from '@shared/html/element-ids'
import { emit } from '../../lib/event-bus'
import {
  MAX_IMAGE_SIDE,
  checkDataUrl,
  fitImage,
  isSupportedImageType,
  readFileAsDataUrl,
  toImageInput,
} from '../chat/attachments'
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
    void pasteImage(image)
    return true
  }
  // With Paste moved to other keys, this chord no longer pastes elements.
  return !!bound && perform(bound)
}

/** A pasted image: a new frame in its shape, holding it, selected and in view. */
async function pasteImage(file: Blob): Promise<void> {
  const bitmap = isSupportedImageType(file.type)
    ? await createImageBitmap(file).catch(() => null)
    : null
  if (!bitmap) return fail('Only PNG, JPEG or WebP images can be pasted')
  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, bitmap.width))
  const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width))

  // The image is saved inside the project, so keep no more than 2x what the frame shows.
  const original = toImageInput({ kind: 'image', dataUrl: await readFileAsDataUrl(file) })
  if (!original) return fail('Couldn’t read the pasted image')
  const image = await fitImage(original, Math.min(MAX_IMAGE_SIDE, Math.max(width, height) * 2))
  const checked = checkDataUrl(`data:${image.mediaType};base64,${image.data}`, 'Pasted image')
  if (!checked.ok) return fail(checked.error)

  const html = normalizeScreenHtml(
    `<main class="min-h-screen bg-background"><img src="${checked.attachment.dataUrl}" alt="Pasted image" class="block h-auto w-full"></main>`,
  )
  const id = createFrame(undefined, { width, height }, html)
  if (id) emit({ type: 'canvas/focus-screen', screenId: id })
}
