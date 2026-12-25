import { describe, expect, it, vi } from 'vitest'
import { framesForScreen, registerFrame, scrollFrameTo, scrollScreenTo } from './frame-registry'

describe('frame registry', () => {
  it('routes scroll requests to the frames of a screen', () => {
    const a = vi.fn()
    const b = vi.fn()
    const other = vi.fn()
    const offA = registerFrame('scr_one:var_a', a)
    registerFrame('scr_one:var_b:alt', b)
    registerFrame('scr_two:var_c', other)
    expect(framesForScreen('scr_one')).toEqual(['scr_one:var_a', 'scr_one:var_b:alt'])

    expect(scrollScreenTo('scr_one', 'el_abc123', { block: 'center' })).toBe(2)
    expect(a).toHaveBeenCalledWith({
      target: 'dv-frame',
      type: 'scroll-to',
      elementId: 'el_abc123',
      block: 'center',
    })
    expect(b).toHaveBeenCalledTimes(1)
    expect(other).not.toHaveBeenCalled()

    offA()
    expect(scrollFrameTo('scr_one:var_a', 'el_abc123')).toBe(false)
  })

  it('an old registration cannot remove a newer one for the same frame', () => {
    const first = vi.fn()
    const second = vi.fn()
    const offFirst = registerFrame('scr_x:var_x', first)
    registerFrame('scr_x:var_x', second)
    offFirst()
    expect(scrollFrameTo('scr_x:var_x', 'el_abc123')).toBe(true)
    expect(second).toHaveBeenCalled()
  })
})
