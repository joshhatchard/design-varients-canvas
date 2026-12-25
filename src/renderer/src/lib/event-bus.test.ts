import { describe, expect, it, vi } from 'vitest'
import { emit, on } from './event-bus'

describe('event bus', () => {
  it('delivers events by type', () => {
    const cb = vi.fn()
    const off = on('canvas/zoom-to-fit', cb)
    emit({ type: 'canvas/zoom-to-fit' })
    emit({ type: 'chat/focus-input' })
    off()
    emit({ type: 'canvas/zoom-to-fit' })
    expect(cb).toHaveBeenCalledTimes(1)
  })
})
