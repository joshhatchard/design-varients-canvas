import { DEVICE_SIZES, type DevicePreset, type FrameRect, type Screen } from '@shared/types'

/**
 * Device sizing for a screen's frame. Screens are responsive HTML, so changing
 * the frame width is all it takes to see the mobile layout: the iframe's real
 * viewport width drives Tailwind's breakpoints.
 */
export type ScreenDevice = Screen['device']

export function isMobile(screen: Pick<Screen, 'device'>): boolean {
  return screen.device === 'mobile'
}

/** The frame for a device preset, keeping the frame's top-left corner where it is. */
export function frameForDevice(frame: FrameRect, device: DevicePreset): FrameRect {
  const size = DEVICE_SIZES[device]
  return { x: frame.x, y: frame.y, width: size.width, height: size.height }
}

/** Patch for `updateScreen` that switches a screen to a device preset. */
export function devicePatch(
  screen: Pick<Screen, 'frame'>,
  device: DevicePreset,
): Pick<Screen, 'device' | 'frame'> {
  return { device, frame: frameForDevice(screen.frame, device) }
}

/**
 * Mobile ↔ wide toggle: mobile goes back to `wide` (the app's default device,
 * desktop unless told otherwise); anything else goes to mobile.
 */
export function toggleMobilePatch(
  screen: Pick<Screen, 'device' | 'frame'>,
  wide: Exclude<DevicePreset, 'mobile'> = 'desktop',
): Pick<Screen, 'device' | 'frame'> {
  return devicePatch(screen, isMobile(screen) ? wide : 'mobile')
}

/** Which preset a frame size matches, or 'custom'. */
export function deviceForSize(width: number, height: number): ScreenDevice {
  const hit = (Object.keys(DEVICE_SIZES) as DevicePreset[]).find(
    (d) =>
      DEVICE_SIZES[d].width === Math.round(width) && DEVICE_SIZES[d].height === Math.round(height),
  )
  return hit ?? 'custom'
}
