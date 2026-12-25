import { afterEach, describe, expect, it, vi } from 'vitest'
import { replayFrameKey } from './frame-keys'

const msg = (key: string, code: string, extra = {}) => ({
  source: 'dv-frame' as const,
  frameId: 'f',
  type: 'keydown' as const,
  key,
  code,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  repeat: false,
  ...extra,
})

describe('replayFrameKey', () => {
  const seen: KeyboardEvent[] = []
  const h = (e: KeyboardEvent) => seen.push(e)
  afterEach(() => {
    window.removeEventListener('keydown', h)
    seen.length = 0
    vi.restoreAllMocks()
  })

  it('dispatches the key on the window with modifiers', () => {
    window.addEventListener('keydown', h)
    replayFrameKey(msg('z', 'KeyZ', { metaKey: true, shiftKey: true }))
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ key: 'z', code: 'KeyZ', metaKey: true, shiftKey: true })
  })

  it('skips Space so hand mode cannot stick', () => {
    window.addEventListener('keydown', h)
    replayFrameKey(msg(' ', 'Space'))
    expect(seen).toHaveLength(0)
  })
})
