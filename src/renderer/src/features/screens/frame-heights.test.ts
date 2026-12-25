import { beforeEach, describe, expect, it } from 'vitest'
import type { Screen } from '@shared/types'
import {
  clearContentHeights,
  contentKey,
  getContentHeight,
  screenDisplayHeight,
  setContentHeight,
  variantDisplayHeight,
} from './frame-heights'

beforeEach(clearContentHeights)

describe('frame heights', () => {
  it('keeps one height per variant and width, rounded up and capped', () => {
    setContentHeight(contentKey('var_a', 1440), 2400.2)
    setContentHeight(contentKey('var_a', 390), 5200)
    expect(getContentHeight(contentKey('var_a', 1440))).toBe(2401)
    expect(getContentHeight(contentKey('var_a', 390))).toBe(5200)
    setContentHeight(contentKey('var_b', 1440), 1e9)
    expect(getContentHeight(contentKey('var_b', 1440))).toBe(20_000)
    setContentHeight(contentKey('var_c', 1440), Number.NaN)
    expect(getContentHeight(contentKey('var_c', 1440))).toBeUndefined()
  })

  it('never draws a page shorter than its viewport', () => {
    setContentHeight(contentKey('var_a', 1440), 600)
    expect(variantDisplayHeight('var_a' as never, 1440, 1024)).toBe(1024)
    setContentHeight(contentKey('var_a', 1440), 3000)
    expect(variantDisplayHeight('var_a' as never, 1440, 1024)).toBe(3000)
    expect(variantDisplayHeight(undefined, 1440, 1024)).toBe(1024)
  })

  it('measures a screen by the variant the canvas shows', () => {
    const screen = {
      frame: { x: 0, y: 0, width: 1440, height: 1024 },
      currentVariantId: 'var_b',
      variants: [
        { id: 'var_a', status: 'ready' },
        { id: 'var_b', status: 'ready' },
        { id: 'var_c', status: 'streaming' },
      ],
    } as unknown as Screen
    setContentHeight(contentKey('var_b', 1440), 2600)
    setContentHeight(contentKey('var_c', 1440), 9000)
    expect(screenDisplayHeight(screen)).toBe(2600)
  })
})
