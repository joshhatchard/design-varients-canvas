import { describe, expect, it } from 'vitest'
import { boundsOf, canvasToScreen, fitRect, screenToCanvas, zoomAt } from './viewport'

describe('viewport math', () => {
  const v = { x: 100, y: 50, zoom: 0.5 }
  it('round-trips coordinates', () => {
    const c = screenToCanvas(v, 200, 100)
    expect(canvasToScreen(v, c.x, c.y)).toEqual({ x: 200, y: 100 })
  })
  it('zooms around a fixed point', () => {
    const before = screenToCanvas(v, 300, 300)
    const z = zoomAt(v, 2, 300, 300)
    const after = screenToCanvas(z, 300, 300)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })
  it('fits bounds', () => {
    const b = boundsOf([
      { x: 0, y: 0, width: 100, height: 100 },
      { x: 200, y: 0, width: 100, height: 100 },
    ])!
    expect(b.width).toBe(300)
    const f = fitRect(b, 1000, 600, 0)
    expect(f.zoom).toBe(1)
  })
  it('leaves extra room above and below when asked', () => {
    const rect = { x: 0, y: 0, width: 400, height: 500 }
    const plain = fitRect(rect, 1000, 600, 50)
    const roomy = fitRect(rect, 1000, 600, 50, 1, { top: 60, bottom: 40 })
    expect(roomy.zoom).toBeLessThan(plain.zoom)
    // The rect sits in the band between the insets: 50 + 60 from the top, 50 + 40 from the bottom.
    const top = canvasToScreen(roomy, 0, 0).y
    const bottom = canvasToScreen(roomy, 0, 500).y
    expect(top).toBeCloseTo(110)
    expect(600 - bottom).toBeCloseTo(90)
  })
})

describe('zoom steps', () => {
  it('steps between stops', async () => {
    const { nextZoomStep, MAX_ZOOM, MIN_ZOOM } = await import('./viewport')
    expect(nextZoomStep(1, 1)).toBe(1.5)
    expect(nextZoomStep(1, -1)).toBe(0.75)
    expect(nextZoomStep(0.8, -1)).toBe(0.75)
    expect(nextZoomStep(0.8, 1)).toBe(1)
    expect(nextZoomStep(4, 1)).toBe(MAX_ZOOM)
    expect(nextZoomStep(0.02, -1)).toBe(MIN_ZOOM)
  })
  it('zooms around the centre and reports the visible rect', async () => {
    const { zoomAtCenter, visibleRect } = await import('./viewport')
    const v = zoomAtCenter({ x: 0, y: 0, zoom: 1 }, 2, 800, 600)
    expect(v).toEqual({ x: 200, y: 150, zoom: 2 })
    expect(visibleRect(v, 800, 600)).toEqual({ x: 200, y: 150, width: 400, height: 300 })
  })
})
