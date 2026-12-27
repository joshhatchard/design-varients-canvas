import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ScreenOverlay } from './ScreenOverlay'

const boxes = {
  el_btn001: { x: 10, y: 40, width: 120, height: 32, tag: 'button' },
  el_card01: { x: 0, y: 0, width: 300, height: 200, tag: 'div' },
}

afterEach(cleanup)

describe('ScreenOverlay', () => {
  it('draws selection with tag and size labels, and hover separately', () => {
    render(<ScreenOverlay boxes={boxes} hoverId="el_card01" selectedId="el_btn001" zoom={1} />)
    const sel = screen.getByTestId('dv-selection-box')
    expect(sel).toHaveStyle({ left: '10px', top: '40px', width: '120px', height: '32px' })
    expect(sel).toHaveTextContent('button')
    expect(sel).toHaveTextContent('120 × 32')
    expect(screen.getByTestId('dv-hover-box')).toHaveStyle({ width: '300px' })
  })

  it('hides the hover box on the selected element', () => {
    render(<ScreenOverlay boxes={boxes} hoverId="el_btn001" selectedId="el_btn001" zoom={1} />)
    expect(screen.queryByTestId('dv-hover-box')).toBeNull()
  })

  it('keeps lines one screen pixel wide at any zoom', () => {
    render(<ScreenOverlay boxes={boxes} hoverId={null} selectedId="el_btn001" zoom={0.5} />)
    expect(screen.getByTestId('dv-selection-box')).toHaveStyle({ borderWidth: '2px' })
  })

  it('draws a line where a dragged element will land', () => {
    render(
      <ScreenOverlay
        boxes={boxes}
        hoverId={null}
        selectedId="el_btn001"
        zoom={0.5}
        drop={{ x: 10, y: 100, width: 200, height: 0 }}
      />,
    )
    expect(screen.getByTestId('dv-drop-indicator')).toHaveStyle({
      left: '10px',
      top: '97px',
      width: '200px',
      height: '6px',
    })
  })

  it('draws nothing for elements that are gone', () => {
    render(
      <ScreenOverlay boxes={{ el_x00001: null }} hoverId="el_x00001" selectedId={null} zoom={1} />,
    )
    expect(screen.queryByTestId('dv-hover-box')).toBeNull()
  })
})
