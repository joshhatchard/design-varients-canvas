import { afterEach, describe, expect, it, vi } from 'vitest'
import { forwardFrameKey } from './forwardKey'

const msg = (key: string, code: string) => ({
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
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('forwardFrameKey', () => {
  it('replays ordinary keys on the window', () => {
    const seen: string[] = []
    const h = (e: KeyboardEvent) => seen.push(e.code)
    window.addEventListener('keydown', h)
    forwardFrameKey(msg('2', 'Digit2'))
    window.removeEventListener('keydown', h)
    expect(seen).toEqual(['Digit2'])
  })

  it("doesn't replay Space (no keyup would follow) and hands focus back to the app", () => {
    const iframe = document.createElement('iframe')
    document.body.appendChild(iframe)
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(iframe)
    const blur = vi.spyOn(iframe, 'blur')
    const seen: string[] = []
    const h = (e: KeyboardEvent) => seen.push(e.code)
    window.addEventListener('keydown', h)
    forwardFrameKey(msg(' ', 'Space'))
    window.removeEventListener('keydown', h)
    expect(seen).toEqual([])
    expect(blur).toHaveBeenCalled()
  })
})
