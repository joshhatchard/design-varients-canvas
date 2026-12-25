import { Monitor, Smartphone } from 'lucide-react'
import type { DevicePreset, Screen } from '@shared/types'
import { cn } from '../../lib/utils'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { devicePatch, type ScreenDevice } from './device'

const OPTIONS: { device: 'desktop' | 'mobile'; label: string; Icon: typeof Monitor }[] = [
  { device: 'desktop', label: 'Desktop frame', Icon: Monitor },
  { device: 'mobile', label: 'Mobile frame', Icon: Smartphone },
]

/**
 * Two-button segmented control: desktop or mobile frame. Sized in canvas space
 * and divided by `zoom`, so it reads the same at any zoom when placed next to a
 * screen's name label. Presentational; see ScreenDeviceToggle for the wired one.
 */
export function DeviceToggle({
  device,
  onChange,
  zoom = 1,
  className,
}: {
  device: ScreenDevice
  onChange: (device: 'desktop' | 'mobile') => void
  zoom?: number
  className?: string
}) {
  const s = (px: number) => px / Math.max(zoom, 0.01)
  const wide = device !== 'mobile'
  return (
    <div
      role="radiogroup"
      aria-label="Frame size"
      className={cn('inline-flex items-center rounded-md bg-panel', className)}
      style={{ padding: s(2), gap: s(2) }}
      // Don't start a canvas pan/drag or select the screen when pressing the toggle.
      onPointerDown={(e) => e.stopPropagation()}
    >
      {OPTIONS.map(({ device: d, label, Icon }) => {
        const active = d === 'mobile' ? !wide : wide
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => !active && onChange(d)}
            className={cn(
              'inline-flex items-center justify-center rounded-sm',
              active ? 'bg-panel-hover text-ink' : 'text-ink-3 hover:text-ink',
            )}
            style={{ width: s(20), height: s(18) }}
          >
            <Icon style={{ width: s(12), height: s(12) }} strokeWidth={1.5} />
          </button>
        )
      })}
    </div>
  )
}

/** DeviceToggle wired to the project store for one screen. */
export function ScreenDeviceToggle({
  screen,
  zoom,
  className,
}: {
  screen: Screen
  zoom?: number
  className?: string
}) {
  const updateScreen = useProject((st) => st.updateScreen)
  const defaultDevice = useSettings((st) => st.settings.defaultDevice)
  const wide: Exclude<DevicePreset, 'mobile'> =
    defaultDevice && defaultDevice !== 'mobile' ? defaultDevice : 'desktop'
  return (
    <DeviceToggle
      device={screen.device}
      zoom={zoom}
      className={className}
      onChange={(d) =>
        updateScreen(screen.id, devicePatch(screen, d === 'mobile' ? 'mobile' : wide))
      }
    />
  )
}
