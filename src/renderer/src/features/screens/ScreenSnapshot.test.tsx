import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ScreenSnapshot } from './ScreenSnapshot'
import { toSnapshot } from './snapshot'
import { clearSnapshots, getSnapshot, setSnapshot, useFrameSnapshot } from './snapshot-cache'

afterEach(() => {
  cleanup()
  clearSnapshots()
  document.head.querySelectorAll('link[data-dv-fonts]').forEach((l) => l.remove())
})

const raw = {
  html: '<main data-dv-id="el_main01"><h1 class="text-2xl">Pricing</h1></main>',
  css: '.text-2xl{font-size:1.5rem}@media (width >= 48rem){.md\\:flex{display:flex}}',
  fontsUrl: 'https://fonts.googleapis.com/css2?family=Inter',
  viewportWidth: 390,
  viewportHeight: 844,
  scrollY: 120,
  contentHeight: 1600,
}

describe('ScreenSnapshot', () => {
  it('shows the fallback until the frame has a snapshot', () => {
    render(<ScreenSnapshot frameId="scr_a:var_a" width={390} height={844} fallback="Loading" />)
    expect(screen.getByTestId('dv-snapshot-fallback')).toHaveTextContent('Loading')
  })

  it('renders the snapshot inert in a shadow root, scrolled like the frame', () => {
    render(<ScreenSnapshot frameId="scr_a:var_a" width={390} height={844} />)
    act(() => setSnapshot('scr_a:var_a', toSnapshot(raw)))
    const host = screen.getByTestId('dv-snapshot')
    expect(host).toHaveAttribute('inert')
    expect(host).toHaveStyle({ width: '390px', height: '844px' })
    const shadow = host.shadowRoot!
    expect(shadow.querySelector('h1')!.textContent).toBe('Pricing')
    expect(shadow.querySelector('style')!.textContent).toContain('@container dv-frame')
    expect(shadow.querySelector<HTMLElement>('.dv-snap-body')!.style.transform).toBe(
      'translateY(-120px)',
    )
    expect(document.head.querySelectorAll('link[data-dv-fonts]')).toHaveLength(1)
  })

  it('adds a fonts stylesheet only once across snapshots', () => {
    render(
      <>
        <ScreenSnapshot frameId="scr_a:var_a" width={390} height={844} />
        <ScreenSnapshot frameId="scr_b:var_b" width={390} height={844} />
      </>,
    )
    act(() => {
      setSnapshot('scr_a:var_a', toSnapshot(raw))
      setSnapshot('scr_b:var_b', toSnapshot(raw))
    })
    expect(document.head.querySelectorAll('link[data-dv-fonts]')).toHaveLength(1)
  })
})

describe('snapshot cache', () => {
  it('notifies subscribers and keeps the newest entries', () => {
    const { result } = renderHook(() => useFrameSnapshot('scr_c:var_c'))
    expect(result.current).toBeUndefined()
    act(() => setSnapshot('scr_c:var_c', toSnapshot(raw)))
    expect(result.current?.height).toBe(844)

    for (let i = 0; i < 130; i++) setSnapshot(`scr_${i}:v`, toSnapshot(raw))
    expect(getSnapshot('scr_c:var_c')).toBeUndefined()
    expect(getSnapshot('scr_129:v')).toBeDefined()
  })
})
