import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useProject } from '../../state/project-store'
import { thumbnailKey, watchThumbnails } from './thumbnails'

beforeEach(() => {
  vi.useFakeTimers()
  useProject.getState().close()
})
afterEach(() => vi.useRealTimers())

function setup() {
  const st = useProject.getState()
  st.newProject('Demo')
  const id = st.addScreen({ name: 'Home' })
  return id
}

describe('thumbnails', () => {
  it('has no key until a screen has a finished design', () => {
    setup()
    expect(thumbnailKey(useProject.getState().project)).toBeNull()
  })

  it('renders a few seconds after the first screen changes, once', async () => {
    const screenId = setup()
    const render = vi.fn(async () => 'data:image/png;base64,AA')
    const stop = watchThumbnails({ delayMs: 1000, render })
    useProject.getState().commitVariant(screenId, {
      label: 'A',
      html: '<main>a</main>',
      source: { kind: 'manual' },
    })
    useProject.getState().rename('Demo 2') // unrelated change
    await vi.advanceTimersByTimeAsync(999)
    expect(render).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(10)
    expect(render).toHaveBeenCalledTimes(1)
    expect(useProject.getState().project!.thumbnail).toBe('data:image/png;base64,AA')
    // Writing the thumbnail doesn't trigger another render or an undo step.
    await vi.advanceTimersByTimeAsync(5000)
    expect(render).toHaveBeenCalledTimes(1)
    useProject.getState().commitVariant(screenId, {
      label: 'B',
      html: '<main>bb</main>',
      source: { kind: 'manual' },
    })
    await vi.advanceTimersByTimeAsync(1000)
    expect(render).toHaveBeenCalledTimes(2)
    stop()
  })

  it('leaves a project that opens with a thumbnail alone', async () => {
    const screenId = setup()
    useProject.getState().commitVariant(screenId, {
      label: 'A',
      html: '<main>a</main>',
      source: { kind: 'manual' },
    })
    const p = { ...useProject.getState().project!, thumbnail: 'data:old' }
    useProject.getState().close()
    const render = vi.fn(async () => 'data:new')
    const stop = watchThumbnails({ delayMs: 100, render })
    useProject.getState().load(p)
    await vi.advanceTimersByTimeAsync(500)
    expect(render).not.toHaveBeenCalled()
    stop()
  })
})
