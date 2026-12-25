import type { AppSettings } from '@shared/types'
import { SegmentedControl } from '../../../components/ui/segmented'
import { Select } from '../../../components/ui/select'
import { Switch } from '../../../components/ui/switch'
import { useSettings } from '../../../state/settings-store'
import { SettingsRow, SettingsSection } from '../SettingsRow'

const GRID_SIZES = ['4', '8', '10', '16', '20', '32'] as const

export function CanvasSection() {
  const canvas = useSettings((s) => s.settings.canvas)
  const update = useSettings((s) => s.update)
  const set = (patch: Partial<AppSettings['canvas']>) =>
    void update((s) => ({ ...s, canvas: { ...s.canvas, ...patch } }))

  return (
    <>
      <SettingsSection title="Look">
        <SettingsRow label="Canvas background" description="Pattern behind your frames">
          <Select<'dots' | 'grid' | 'none'>
            aria-label="Canvas background"
            className="w-36"
            value={canvas.showGrid ? (canvas.background ?? 'dots') : 'none'}
            onValueChange={(background) => set({ background, showGrid: background !== 'none' })}
            options={[
              { value: 'dots', label: 'Dots' },
              { value: 'grid', label: 'Grid' },
              { value: 'none', label: 'Plain' },
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Show frame labels" description="Page and variant names above frames">
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={canvas.showFrameLabels ?? true}
              onCheckedChange={(showFrameLabels) => set({ showFrameLabels })}
            />
          )}
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Moving around">
        <SettingsRow
          label="Snap to grid"
          description="Frames line up to the grid when you move them"
        >
          {(id) => (
            <Switch
              aria-labelledby={id}
              checked={canvas.snapToGrid}
              onCheckedChange={(snapToGrid) => set({ snapToGrid })}
            />
          )}
        </SettingsRow>
        <SettingsRow label="Grid size">
          <Select
            aria-label="Grid size"
            className="w-28"
            value={String(canvas.gridSize)}
            onValueChange={(v) => set({ gridSize: Number(v) })}
            options={[
              ...(GRID_SIZES.includes(String(canvas.gridSize) as (typeof GRID_SIZES)[number])
                ? []
                : [{ value: String(canvas.gridSize), label: `${canvas.gridSize} px` }]),
              ...GRID_SIZES.map((g) => ({ value: g, label: `${g} px` })),
            ]}
          />
        </SettingsRow>
        <SettingsRow
          label="Scroll wheel"
          description="Figma zooms with the wheel; most apps pan. Pinch or ⌘/Ctrl + scroll always zooms."
        >
          <SegmentedControl<'pan' | 'zoom'>
            aria-label="Scroll wheel"
            value={canvas.scrollToZoom ? 'zoom' : 'pan'}
            onValueChange={(v) => set({ scrollToZoom: v === 'zoom' })}
            options={[
              { value: 'pan', label: 'Pans' },
              { value: 'zoom', label: 'Zooms' },
            ]}
          />
        </SettingsRow>
      </SettingsSection>
    </>
  )
}
