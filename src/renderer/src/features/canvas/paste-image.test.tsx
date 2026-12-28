import { cleanup, fireEvent, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useShortcuts } from '../../app/useShortcuts'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'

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
