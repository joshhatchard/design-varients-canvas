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
import { createFrame } from './edit-actions'

/** Frame width limits for a pasted image, in canvas px. */
const MIN_WIDTH = 200
const MAX_WIDTH = 800

const fail = (message: string) => emit({ type: 'toast', level: 'error', message })

/** A pasted image: a new frame in its shape, holding it, selected and in view. */
export async function pasteImage(file: File): Promise<void> {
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
