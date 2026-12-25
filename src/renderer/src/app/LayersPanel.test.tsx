import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useProject } from '../state/project-store'
import { useUI } from '../state/ui-store'
import { LayersPanel } from './LayersPanel'

const HTML = `<main data-dv-id="el_main01"><header data-dv-id="el_head01"><a data-dv-id="el_link01">Pricing</a></header><button data-dv-id="el_btn001">Get started</button></main>`

afterEach(cleanup)
beforeEach(() => {
  useProject.getState().close()
  useUI.getState().selectScreens([])
  useUI.getState().hoverElement(null)
})

function setup() {
  const st = useProject.getState()
  st.newProject('Demo')
  const a = st.addScreen({ name: 'Landing' })
  const b = st.addScreen({ name: 'Pricing page' })
  const v = st.commitVariant(a, { label: 'V1', html: HTML, source: { kind: 'import' } })
  render(<LayersPanel />)
  return { a, b, v }
}

describe('LayersPanel', () => {
  it('expands a screen into its element tree and selects elements', () => {
    const { a, v } = setup()
    expect(screen.queryByTestId('layer-el-el_main01')).toBeNull()
    fireEvent.click(screen.getAllByLabelText('Expand')[0]!)
    expect(screen.getByTestId('layer-el-el_main01')).toBeTruthy()
    expect(screen.getByText('Get started')).toBeTruthy()
    expect(screen.getByText('Pricing')).toBeTruthy()

    fireEvent.click(screen.getByTestId('layer-el-el_btn001'))
    expect(useUI.getState().selectedElement).toEqual({
      screenId: a,
      variantId: v,
      elementId: 'el_btn001',
    })
    expect(screen.getByTestId('layer-el-el_btn001').getAttribute('aria-selected')).toBe('true')

    fireEvent.pointerEnter(screen.getByTestId('layer-el-el_link01'))
    expect(useUI.getState().hoveredElement?.elementId).toBe('el_link01')
    fireEvent.pointerLeave(screen.getByTestId('layer-el-el_link01'))
    expect(useUI.getState().hoveredElement).toBeNull()
  })

  it('collapses nested elements', () => {
    setup()
    fireEvent.click(screen.getAllByLabelText('Expand')[0]!)
    const header = screen.getByTestId('layer-el-el_head01')
    fireEvent.click(header.querySelector('button')!)
    expect(screen.queryByTestId('layer-el-el_link01')).toBeNull()
  })

  it('auto-expands to an element selected on the canvas', () => {
    const { a, v } = setup()
    act(() =>
      useUI
        .getState()
        .selectElement({ screenId: a, variantId: v, elementId: 'el_link01' as never }),
    )
    expect(screen.getByTestId('layer-el-el_link01').getAttribute('aria-selected')).toBe('true')
  })

  it('selects screens, shift-click adds, and double-click renames', () => {
    const { a, b } = setup()
    fireEvent.click(screen.getByTestId(`layer-screen-${a}`))
    expect(useUI.getState().selectedScreenIds).toEqual([a])
    fireEvent.click(screen.getByTestId(`layer-screen-${b}`), { shiftKey: true })
    expect(useUI.getState().selectedScreenIds).toEqual([a, b])

    fireEvent.doubleClick(screen.getByTestId(`layer-screen-${b}`))
    const input = screen.getByLabelText('Screen name') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Plans' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(useProject.getState().project!.screens[1]!.name).toBe('Plans')
    expect(screen.queryByLabelText('Screen name')).toBeNull()
  })

  it('shows a hint for screens without a design', () => {
    const { b } = setup()
    const row = screen.getByTestId(`layer-screen-${b}`)
    fireEvent.click(row.querySelector('button')!)
    expect(screen.getByText('No design yet')).toBeTruthy()
  })
})
