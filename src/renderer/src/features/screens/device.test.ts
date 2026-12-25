import { describe, expect, it } from 'vitest'
import { DEVICE_SIZES } from '@shared/types'
import { deviceForSize, devicePatch, frameForDevice, isMobile, toggleMobilePatch } from './device'

const frame = { x: 120, y: -40, width: 1440, height: 1024 }

describe('device sizing', () => {
  it('resizes to the preset and keeps the top-left corner', () => {
    expect(frameForDevice(frame, 'mobile')).toEqual({ x: 120, y: -40, ...DEVICE_SIZES.mobile })
  })

  it('toggles between mobile and the wide default', () => {
    const toMobile = toggleMobilePatch({ device: 'desktop', frame })
    expect(toMobile.device).toBe('mobile')
    expect(toMobile.frame.width).toBe(390)
    const back = toggleMobilePatch({ device: 'mobile', frame: toMobile.frame }, 'laptop')
    expect(back).toEqual(devicePatch({ frame: toMobile.frame }, 'laptop'))
    expect(toggleMobilePatch({ device: 'custom', frame }).device).toBe('mobile')
  })

  it('recognises preset sizes', () => {
    expect(deviceForSize(390, 844)).toBe('mobile')
    expect(deviceForSize(1440, 1024)).toBe('desktop')
    expect(deviceForSize(1000, 700)).toBe('custom')
    expect(isMobile({ device: 'mobile' })).toBe(true)
  })
})
