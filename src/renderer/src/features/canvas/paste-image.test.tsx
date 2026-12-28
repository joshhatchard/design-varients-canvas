import { cleanup, fireEvent, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useShortcuts } from '../../app/useShortcuts'
import { on } from '../../lib/event-bus'
import { currentVariant, useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { useCanvas } from './canvas-store'
import { pasteFromClipboard } from './paste-image'

const screens = () => useProject.getState().project!.screens

const paste = (target: Element) => {
  const file = new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' })
  return fireEvent.paste(target, { clipboardData: { files: [file], items: [] } })
}

describe('pasting an image on the canvas', () => {
  beforeEach(() => {
    useProject.getState().newProject('Demo')
    useUI.getState().goProject()
    // Within the size kept, so nothing is redrawn (there is no 2d context here).
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 1600, height: 900 }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('adds a selected frame holding the image, at a usable size', async () => {
    renderHook(() => useShortcuts())
    paste(document.body)
    await waitFor(() => expect(screens()).toHaveLength(1))
    const [s] = screens()
    expect(s!.frame).toMatchObject({ width: 800, height: 450 })
    expect(s!.variants[0]!.html).toContain('data:image/png;base64,')
    expect(useUI.getState().selectedScreenIds).toEqual([s!.id])
  })

  it('leaves a paste into a text field alone', () => {
    renderHook(() => useShortcuts())
    const input = document.body.appendChild(document.createElement('input'))
    expect(paste(input)).toBe(true)
    expect(screens()).toHaveLength(0)
    input.remove()
  })
})

const HTML = '<main data-dv-id="el_main01"><button data-dv-id="el_btn001">Go</button></main>'
const chord = { key: 'v', code: 'KeyV', metaKey: true }

/** A selected screen whose button has been copied. */
function copiedButton() {
  const id = useProject.getState().addScreen({ name: 'Landing', device: 'mobile', html: HTML })
  useCanvas.getState().setCopiedElement({ html: HTML, elementId: 'el_btn001' })
  useUI.getState().selectScreens([id])
}
const buttons = () => currentVariant(screens()[0])!.html.split('<button').length - 1
const emptyPaste = (target: Element) =>
  fireEvent.paste(target, { clipboardData: { files: [], items: [] } })
const rebindPaste = () =>
  useSettings.setState((s) => ({
    settings: { ...s.settings, shortcuts: { 'edit.paste': 'mod+shift+y' } },
  }))

describe('paste routing', () => {
  beforeEach(() => {
    useProject.getState().newProject('Demo')
    useUI.getState().goProject()
    useUI.getState().selectScreens([])
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 1600, height: 900 }))
  })
  afterEach(() => {
    cleanup()
    useSettings.setState((s) => ({ settings: { ...s.settings, shortcuts: {} } }))
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('pastes the copied element once for ⌘V followed by paste', () => {
    renderHook(() => useShortcuts())
    copiedButton()
    expect(fireEvent.keyDown(document.body, chord)).toBe(true)
    expect(buttons()).toBe(1)
    emptyPaste(document.body)
    expect(buttons()).toBe(2)
  })

  it('leaves a ⌘V forwarded by a frame to the paste message that follows', () => {
    renderHook(() => useShortcuts())
    copiedButton()
    fireEvent.keyDown(window, chord)
    expect(buttons()).toBe(1)
    expect(pasteFromClipboard(null)).toBe(true)
    expect(buttons()).toBe(2)
  })

  it('takes an image from a frame', async () => {
    expect(pasteFromClipboard(new Blob(['x'], { type: 'image/png' }))).toBe(true)
    await waitFor(() => expect(screens()).toHaveLength(1))
  })

  it('stops pasting elements on ⌘V once Paste is rebound, but still pastes images', async () => {
    renderHook(() => useShortcuts())
    copiedButton()
    rebindPaste()
    emptyPaste(document.body)
    expect(buttons()).toBe(1)
    paste(document.body)
    await waitFor(() => expect(screens()).toHaveLength(2))
  })

  it('does nothing from a dialog or outside a project', () => {
    renderHook(() => useShortcuts())
    copiedButton()
    const dialog = document.body.appendChild(document.createElement('div'))
    dialog.setAttribute('role', 'dialog')
    emptyPaste(dialog)
    dialog.remove()
    useUI.setState({ route: { name: 'home' } })
    emptyPaste(document.body)
    expect(buttons()).toBe(1)
  })

  const small = 'data:image/webp;base64,c21hbGw='
  const huge = `data:image/webp;base64,${'A'.repeat(7 * 1024 * 1024)}`
  const png = () => new Blob(['x'], { type: 'image/png' })

  /** A 4000x2000 image and a canvas that encodes to `urls` in turn; returns the sizes drawn. */
  function largeImage(...urls: string[]) {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 4000, height: 2000 }))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
    } as unknown as CanvasRenderingContext2D)
    const sizes: number[][] = []
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (
      this: HTMLCanvasElement,
      type?: string,
    ) {
      expect(type).toBe('image/webp')
      sizes.push([this.width, this.height])
      return urls[Math.min(sizes.length, urls.length) - 1]!
    })
    return sizes
  }

  async function refusal(image: Blob) {
    const errors: string[] = []
    const off = on('toast', (e) => errors.push(e.message))
    pasteFromClipboard(image)
    await waitFor(() => expect(errors).toHaveLength(1))
    off()
    expect(screens()).toHaveLength(0)
    return errors[0]
  }

  it('refuses an unsupported image', async () => {
    expect(await refusal(new Blob(['x'], { type: 'image/gif' }))).toContain('PNG, JPEG or WebP')
  })

  it('scales a large image to twice its frame and saves it compressed', async () => {
    const sizes = largeImage(small)
    pasteFromClipboard(png())
    await waitFor(() => expect(screens()).toHaveLength(1))
    expect(sizes).toEqual([[1600, 800]])
    expect(currentVariant(screens()[0])!.html).toContain(small)
  })

  it('shrinks further while the result is still over the limit', async () => {
    const sizes = largeImage(huge, small)
    pasteFromClipboard(png())
    await waitFor(() => expect(screens()).toHaveLength(1))
    expect(sizes).toEqual([
      [1600, 800],
      [1200, 600],
    ])
  })

  it('gives up with a message when no size fits', async () => {
    largeImage(huge)
    expect(await refusal(png())).toContain('too large')
  })

  it('shows a message when encoding fails', async () => {
    largeImage(small)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(await refusal(png())).toContain('Couldn’t paste')
  })

  it('drops the image if another project was opened meanwhile', async () => {
    let decoded: (bitmap: unknown) => void = () => {}
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => new Promise((resolve) => (decoded = resolve))),
    )
    const read = vi.spyOn(FileReader.prototype, 'readAsDataURL')
    pasteFromClipboard(png())
    useProject.getState().newProject('Other')
    decoded({ width: 100, height: 100 })
    await waitFor(() => expect(read).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screens()).toHaveLength(0)
  })
})
