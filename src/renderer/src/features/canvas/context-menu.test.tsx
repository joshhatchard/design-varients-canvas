import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as generation from '../../state/generation'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { Canvas } from './Canvas'
import { useCanvas } from './canvas-store'
import { menuItems, runMenuAction } from './context-menu'

const HTML = `<main data-dv-id="el_main01"><button data-dv-id="el_btn001">Go</button></main>`

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
beforeEach(() => {
  useProject.getState().close()
  useUI.getState().selectScreens([])
  useUI.getState().goProject()
  useCanvas.setState({ contextMenu: null, renamingScreenId: null, showRulers: false })
})

function setup() {
  const st = useProject.getState()
  st.newProject('Demo')
  const a = st.addScreen({ name: 'Landing', device: 'mobile', at: { x: 0, y: 0 } })
  const b = st.addScreen({ name: 'Pricing', device: 'mobile', at: { x: 600, y: 0 } })
  const v = st.commitVariant(a, { label: 'V', html: HTML, source: { kind: 'import' } })
  st.setViewport({ x: 0, y: 0, zoom: 1 })
  return { a, b, v }
}

const ids = (sections: ReturnType<typeof menuItems>) => sections.flat().map((i) => i.id)

describe('menuItems', () => {
  it('builds menus for canvas, screen and element targets', () => {
    const { a, v } = setup()
    expect(ids(menuItems({ kind: 'canvas' }))).toEqual([
      'zoom-fit',
      'select-all',
      'toggle-rulers',
      'toggle-minimap',
    ])
    expect(ids(menuItems({ kind: 'screen', screenId: a }))).toEqual([
      'vary-screen',
      'copy-html',
      'rename',
      'toggle-device',
      'zoom-to-screen',
      'paste',
      'duplicate',
      'delete',
    ])
    expect(
      ids(
        menuItems({ kind: 'element', screenId: a, variantId: v, elementId: 'el_btn001' as never }),
      ),
    ).toEqual(['vary-element', 'copy-html', 'copy', 'paste', 'select-screen', 'zoom-to-screen'])
  })

  it('disables single-screen items for a multi-selection and copy without html', () => {
    const { a, b } = setup()
    const one = menuItems({ kind: 'screen', screenId: b }).flat()
    expect(one.find((i) => i.id === 'copy-html')!.disabled).toBe(true)
    useUI.getState().selectScreens([a, b])
    const many = menuItems({ kind: 'screen', screenId: a }).flat()
    expect(many.find((i) => i.id === 'rename')!.disabled).toBe(true)
    expect(many.find((i) => i.id === 'duplicate')!.disabled).toBeFalsy()
  })
})

describe('runMenuAction', () => {
  it('duplicates and deletes the selection in one undo step', () => {
    const { a, b } = setup()
    useUI.getState().selectScreens([a, b])
    runMenuAction('delete', { kind: 'screen', screenId: a })
    expect(useProject.getState().project!.screens).toHaveLength(0)
    useProject.getState().undo()
    expect(useProject.getState().project!.screens).toHaveLength(2)
    runMenuAction('duplicate', { kind: 'screen', screenId: b })
    expect(useProject.getState().project!.screens).toHaveLength(3)
    expect(useUI.getState().selectedScreenIds).toHaveLength(1)
  })

  it('toggles the device and starts a rename', () => {
    const { a } = setup()
    runMenuAction('toggle-device', { kind: 'screen', screenId: a })
    expect(useProject.getState().project!.screens[0]!.device).not.toBe('mobile')
    runMenuAction('rename', { kind: 'screen', screenId: a })
    expect(useCanvas.getState().renamingScreenId).toBe(a)
  })

  it('copies screen or element html', async () => {
    const { a, v } = setup()
    const write = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: write },
    })
    runMenuAction('copy-html', {
      kind: 'element',
      screenId: a,
      variantId: v,
      elementId: 'el_btn001' as never,
    })
    await Promise.resolve()
    expect(write).toHaveBeenCalledWith(expect.stringContaining('data-dv-id="el_btn001"'))
    expect(write.mock.calls[0]![0]).not.toContain('el_main01')
  })

  it('copies an element and pastes it on a page', () => {
    const { a, v } = setup()
    const target = {
      kind: 'element' as const,
      screenId: a,
      variantId: v,
      elementId: 'el_btn001' as never,
    }
    useCanvas.setState({ copiedElement: null })
    const paste = () =>
      menuItems(target)
        .flat()
        .find((i) => i.id === 'paste')!
    expect(paste().disabled).toBe(true)
    runMenuAction('copy', target)
    expect(paste().disabled).toBe(false)
    runMenuAction('paste', { kind: 'screen', screenId: a })
    const html = useProject.getState().project!.screens[0]!.variants.at(-1)!.html
    expect(html.match(/<button/g)).toHaveLength(2)
  })

  it('starts page and element variants without real AI', () => {
    const { a, v } = setup()
    const page = vi.spyOn(generation, 'generateScreenVariants').mockResolvedValue('vg_x' as never)
    const el = vi.spyOn(generation, 'generateElementVariants').mockResolvedValue(null)
    runMenuAction('vary-screen', { kind: 'screen', screenId: a })
    expect(page).toHaveBeenCalledWith(a, 'Fresh take on Landing')
    runMenuAction('vary-element', {
      kind: 'element',
      screenId: a,
      variantId: v,
      elementId: 'el_btn001' as never,
    })
    expect(el).toHaveBeenCalledWith(a, 'el_btn001', expect.any(String))
    expect(useUI.getState().selectedElement?.elementId).toBe('el_btn001')
  })
})

describe('ContextMenu on the canvas', () => {
  it('opens on the background and runs an item', () => {
    setup()
    render(<Canvas />)
    fireEvent.contextMenu(screen.getByTestId('canvas'), { clientX: 50, clientY: 60 })
    expect(screen.getByTestId('context-menu')).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitem', { name: /Show rulers/ }))
    expect(screen.queryByTestId('context-menu')).toBeNull()
    expect(useCanvas.getState().showRulers).toBe(true)
  })

  it('opens the screen menu from a label, selecting it, and closes on Escape', () => {
    const { b } = setup()
    render(<Canvas />)
    fireEvent.contextMenu(screen.getByText('Pricing'), { clientX: 5, clientY: 5 })
    expect(useUI.getState().selectedScreenIds).toEqual([b])
    expect(screen.getByRole('menuitem', { name: /Duplicate/ })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('context-menu')).toBeNull()
  })

  it('renames a screen inline from the canvas label', () => {
    const { a } = setup()
    render(<Canvas />)
    fireEvent.doubleClick(screen.getByText('Landing'))
    const input = screen.getByLabelText('Screen name') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Home' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(useProject.getState().project!.screens.find((s) => s.id === a)!.name).toBe('Home')
    expect(useCanvas.getState().renamingScreenId).toBeNull()
    act(() => useCanvas.getState().setRenaming(a))
    fireEvent.keyDown(screen.getByLabelText('Screen name'), { key: 'Escape' })
    expect(useProject.getState().project!.screens.find((s) => s.id === a)!.name).toBe('Home')
  })
})
