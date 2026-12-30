import { newDesignSystemId, nowIso } from '@shared/ids'
import type { DesignSystem } from '@shared/types'
import { useSettings } from '../../state/settings-store'

const EMPTY: DesignSystem[] = []

export const useDesignSystemLibrary = () =>
  useSettings((s) => s.settings.designSystemLibrary ?? EMPTY)

/** Save a detached snapshot, or replace an existing library entry when editing it. */
export async function saveToLibrary(
  system: Pick<DesignSystem, 'name' | 'tokens' | 'brief' | 'guidelines'>,
  id = newDesignSystemId(),
): Promise<DesignSystem> {
  const { name, tokens, brief, guidelines } = system
  const saved: DesignSystem = {
    ...structuredClone({ name, tokens, brief, guidelines }),
    id,
    variantGroups: [],
    updatedAt: nowIso(),
  }
  const previous = useSettings.getState().settings.designSystemLibrary
  const library = [saved, ...(previous ?? EMPTY).filter((d) => d.id !== id)]
  try {
    await useSettings.getState().update({ designSystemLibrary: library })
  } catch (error) {
    const { settings } = useSettings.getState()
    if (settings.designSystemLibrary === library)
      useSettings.setState({ settings: { ...settings, designSystemLibrary: previous } })
    throw error
  }
  return saved
}
