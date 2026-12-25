import { DEVICE_SIZES } from '@shared/types'
import { SAMPLE_SCREENS, type SampleScreen } from '@shared/design-system/samples'
import { tokenUsage, type TokenUsage } from '@shared/design-system/usage'
import { useMemo } from 'react'
import { currentVariant, useProject } from '../../state/project-store'
import { useDsEditor } from './editor-store'

export interface PreviewScreen extends SampleScreen {
  sample: boolean
}

/**
 * Screens to preview tokens on: the project's real screens (their current
 * variant) first, then the built-in samples when there are fewer than `min`.
 */
export function usePreviewScreens(min = 2): PreviewScreen[] {
  const screens = useProject((s) => s.project?.screens)
  return useMemo(() => {
    const real: PreviewScreen[] = []
    for (const s of screens ?? []) {
      const v = currentVariant(s)
      if (!v || v.status !== 'ready' || !v.html) continue
      const size = s.device === 'custom' ? s.frame : DEVICE_SIZES[s.device]
      real.push({
        id: s.id,
        name: s.name,
        width: size.width,
        height: Math.min(size.height, 1100),
        html: v.html,
        sample: false,
      })
    }
    const samples = SAMPLE_SCREENS.slice(0, Math.max(0, min - real.length)).map((s) => ({
      ...s,
      sample: true,
    }))
    return [...real, ...samples]
  }, [screens, min])
}

/** The screen chosen for previews in the editor (or the first available). */
export function usePreviewScreen(): PreviewScreen {
  const screens = usePreviewScreens(1)
  const picked = useDsEditor((s) => s.previewScreenId)
  return screens.find((s) => s.id === picked) ?? screens[0]!
}

/** Token usage counts across the project's current screens. */
export function useTokenUsage(): TokenUsage | null {
  const screens = useProject((s) => s.project?.screens)
  const tokens = useProject((s) => s.project?.designSystem.tokens)
  return useMemo(() => {
    if (!tokens) return null
    const htmls = (screens ?? []).map((s) => currentVariant(s)?.html ?? '').filter(Boolean)
    return tokenUsage(tokens, htmls)
  }, [screens, tokens])
}
