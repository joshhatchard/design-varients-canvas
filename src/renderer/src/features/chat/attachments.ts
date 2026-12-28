import type { AIImageInput, ChatAttachment } from '@shared/types'

/** Image attachments for chat: reference screenshots, moodboards, sketches. */

export const MAX_ATTACHMENTS = 4
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
type ImageType = (typeof TYPES)[number]

export function isSupportedImageType(type: string): type is ImageType {
  return (TYPES as readonly string[]).includes(type)
}

const DATA_URL = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i

/** Bytes in a base64 data URL. */
export function dataUrlBytes(dataUrl: string): number {
  const b64 = DATA_URL.exec(dataUrl)?.[2]?.replace(/\s/g, '') ?? ''
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.floor((b64.length * 3) / 4) - pad
}

export type AttachmentResult =
  { ok: true; attachment: ChatAttachment } | { ok: false; error: string }

/** Check a data URL is a supported image under the size limit. */
export function checkDataUrl(dataUrl: string, name?: string): AttachmentResult {
  const m = DATA_URL.exec(dataUrl)
  const label = name ? `“${name}”` : 'That file'
  if (!m) return { ok: false, error: `${label} isn’t an image I can read.` }
  if (!isSupportedImageType(m[1]!.toLowerCase()))
    return { ok: false, error: `${label} is ${m[1]}. Use PNG, JPEG or WebP.` }
  if (dataUrlBytes(dataUrl) > MAX_IMAGE_BYTES)
    return { ok: false, error: `${label} is over 5 MB. Try a smaller screenshot.` }
  return { ok: true, attachment: { kind: 'image', dataUrl, name } }
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(fr.error ?? new Error('Could not read file'))
    fr.readAsDataURL(file)
  })
}

export async function fileToAttachment(file: File): Promise<AttachmentResult> {
  if (!isSupportedImageType(file.type))
    return {
      ok: false,
      error: `“${file.name}” isn’t a PNG, JPEG or WebP image.`,
    }
  if (file.size > MAX_IMAGE_BYTES)
    return { ok: false, error: `“${file.name}” is over 5 MB. Try a smaller screenshot.` }
  return checkDataUrl(await readFileAsDataUrl(file), file.name)
}

/** Image files from a paste or drop event's DataTransfer. */
export function imageFiles(dt: DataTransfer | null): File[] {
  if (!dt) return []
  const files = Array.from(dt.files ?? [])
  if (files.length) return files.filter((f) => f.type.startsWith('image/'))
  return Array.from(dt.items ?? [])
    .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
    .map((i) => i.getAsFile())
    .filter((f): f is File => !!f)
}

/** The longest side, in pixels, a vision model accepts. Full-page captures often exceed it. */
export const MAX_IMAGE_SIDE = 8000

/** Scale an image down to `maxSide`; smaller ones are returned untouched. */
export async function fitImage(
  image: AIImageInput,
  maxSide = MAX_IMAGE_SIDE,
): Promise<AIImageInput> {
  if (typeof createImageBitmap !== 'function') return image
  const bytes = Uint8Array.from(atob(image.data), (c) => c.charCodeAt(0))
  // An unreadable image goes through as is, so the provider can say what's wrong.
  const bitmap = await createImageBitmap(new Blob([bytes], { type: image.mediaType })).catch(
    () => null,
  )
  if (!bitmap) return image
  const scale = maxSide / Math.max(bitmap.width, bitmap.height)
  if (scale >= 1) return image
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(bitmap.width * scale))
  canvas.height = Math.max(1, Math.floor(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const url = canvas.toDataURL(image.mediaType)
  // The browser falls back to PNG for types it can't encode.
  const mediaType = url.startsWith(`data:${image.mediaType}`) ? image.mediaType : 'image/png'
  return { mediaType, data: url.slice(url.indexOf(',') + 1) }
}

/** What the AI runner takes. */
export function toImageInput(a: ChatAttachment): AIImageInput | null {
  const m = DATA_URL.exec(a.dataUrl)
  if (!m || !isSupportedImageType(m[1]!.toLowerCase())) return null
  return { mediaType: m[1]!.toLowerCase() as ImageType, data: m[2]!.replace(/\s/g, '') }
}
