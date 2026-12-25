import { describe, expect, it } from 'vitest'
import { deviceFor, handleCursor, resizeFrame } from './resize'

const f = { x: 100, y: 100, width: 400, height: 300 }

describe('resizeFrame', () => {
  it('moves only the dragged edges', () => {
    expect(resizeFrame(f, 'e', 50, 999).frame).toEqual({ x: 100, y: 100, width: 450, height: 300 })
    expect(resizeFrame(f, 'nw', 20, 30).frame).toEqual({ x: 120, y: 130, width: 380, height: 270 })
    expect(resizeFrame(f, 's', 0, -100).frame).toEqual({ x: 100, y: 100, width: 400, height: 200 })
  })
  it('clamps to the minimum size, keeping the opposite edge', () => {
    const r = resizeFrame(f, 'w', 1000, 0).frame
    expect(r.width).toBe(120)
    expect(r.x + r.width).toBe(500)
  })
  it('keeps the aspect ratio with shift', () => {
    const r = resizeFrame(f, 'se', 80, 0, { keepAspect: true }).frame
    expect(r.width / r.height).toBeCloseTo(4 / 3)
    expect(r.width).toBe(480)
    const e = resizeFrame(f, 'e', 40, 0, { keepAspect: true }).frame
    expect(e).toMatchObject({ width: 440, height: 330 })
  })
  it('resizes around the centre with alt', () => {
    const r = resizeFrame(f, 'e', 50, 0, { fromCenter: true }).frame
    expect(r).toEqual({ x: 50, y: 100, width: 500, height: 300 })
  })
  it('snaps a moving edge to a target and reports a guide', () => {
    const other = { x: 600, y: 0, width: 100, height: 100 }
    const r = resizeFrame(f, 'e', 96, 0, { targets: [other], threshold: 6 })
    expect(r.frame.width).toBe(500)
    expect(r.guides.some((g) => g.axis === 'x' && g.pos === 600)).toBe(true)
  })
  it('names the device for a size', () => {
    expect(deviceFor(390, 844)).toBe('mobile')
    expect(deviceFor(391, 844)).toBe('custom')
  })
  it('maps cursors', () => {
    expect(handleCursor('n')).toBe('ns-resize')
    expect(handleCursor('w')).toBe('ew-resize')
    expect(handleCursor('ne')).toBe('nesw-resize')
    expect(handleCursor('se')).toBe('nwse-resize')
  })
})
