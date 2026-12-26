import type { UIStyle } from '@shared/types'
import { useSettings } from '../state/settings-store'

/** The app's visual style: ?ds=… (design review preview) or Settings > Appearance > Style. */
export function useUIStyle(): UIStyle {
  const style = useSettings((s) => s.settings.ui?.style ?? 'classic')
  const preview = new URLSearchParams(location.search).get('ds') as UIStyle | null
  return preview ?? style
}
