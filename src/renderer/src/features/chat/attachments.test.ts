import { describe, expect, it } from 'vitest'
import { checkDataUrl, dataUrlBytes, fileToAttachment, toImageInput } from './attachments'

const PNG = 'data:image/png;base64,iVBORw0KGgo='

describe('attachments', () => {
  it('accepts small PNG/JPEG/WebP data URLs', () => {
    expect(checkDataUrl(PNG, 'a.png')).toEqual({
      ok: true,
      attachment: { kind: 'image', dataUrl: PNG, name: 'a.png' },
    })
    expect(dataUrlBytes(PNG)).toBe(8)
  })

  it('rejects other types and big files', () => {
    expect(checkDataUrl('data:image/gif;base64,R0lG', 'a.gif')).toMatchObject({ ok: false })
    expect(checkDataUrl('hello')).toMatchObject({ ok: false })
    const big = `data:image/png;base64,${'A'.repeat(7 * 1024 * 1024)}`
    expect(checkDataUrl(big)).toMatchObject({ ok: false, error: expect.stringContaining('5 MB') })
  })

  it('reads files', async () => {
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'shot.png', { type: 'image/png' })
    const r = await fileToAttachment(file)
    expect(r.ok).toBe(true)
    const txt = new File(['hi'], 'notes.txt', { type: 'text/plain' })
    expect(await fileToAttachment(txt)).toMatchObject({ ok: false })
  })

  it('converts to the runner image format', () => {
    expect(toImageInput({ kind: 'image', dataUrl: PNG })).toEqual({
      mediaType: 'image/png',
      data: 'iVBORw0KGgo=',
    })
    expect(toImageInput({ kind: 'image', dataUrl: 'nope' })).toBeNull()
  })
})
