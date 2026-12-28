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

  it.each([
    ['an unsupported', new Blob(['x'], { type: 'image/gif' })],
    ['an oversized', new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' })],
  ])('refuses %s image', async (_, image) => {
    const errors: string[] = []
    const off = on('toast', (e) => errors.push(e.message))
    pasteFromClipboard(image)
    await waitFor(() => expect(errors).toHaveLength(1))
    off()
    expect(screens()).toHaveLength(0)
  })

  it('scales a large image down to twice its frame before saving it', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 4000, height: 2000 }))
    const size: number[] = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      size.push(this.width, this.height)
      return 'data:image/png;base64,c21hbGw='
    })
    pasteFromClipboard(new Blob(['x'], { type: 'image/png' }))
    await waitFor(() => expect(screens()).toHaveLength(1))
    expect(size).toEqual([1600, 800])
    expect(currentVariant(screens()[0])!.html).toContain('c21hbGw=')
  })
})
