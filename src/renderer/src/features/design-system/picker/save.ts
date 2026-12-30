import { createDesignSystem, EMPTY_BRIEF } from '@shared/design-system/defaults'
import { recordVersion } from '@shared/design-system/history'
import { normalizeTokens } from '@shared/design-system/normalize'
import { nowIso } from '@shared/ids'
import type {
  DesignBrief,
  DesignGuideline,
  DesignSystem,
  DesignTokens,
  ProjectId,
} from '@shared/types'
import { getBridge } from '../../../platform'
import { useProject } from '../../../state/project-store'
import { FINE_TUNED_LABEL } from '../../home/design-systems'

export function createNewSystem(args: {
  name: string
  tokens: DesignTokens
  brief?: Partial<DesignBrief>
  guidelines?: DesignGuideline[]
}): DesignSystem {
  const name = args.name.trim() || 'Untitled system'
  return {
    ...createDesignSystem(name),
    tokens: normalizeTokens(args.tokens),
    guidelines: structuredClone(args.guidelines ?? []),
    brief: { ...structuredClone(EMPTY_BRIEF), productName: name, ...args.brief },
  }
}

/** The tuned tokens over a project's own, keeping the dark values of its extra colours. */
function tuned(tokens: DesignTokens, own: DesignTokens): DesignTokens {
  const next = normalizeTokens(tokens, own)
  for (const [name, value] of Object.entries(own.darkColors ?? {}))
    if (!(name in tokens.colors) && next.darkColors) next.darkColors[name] = value
  return next
}

/** Writes the tuned tokens (and name) to each project; returns how many were updated. */
export async function saveExistingSystem(args: {
  projectIds: readonly ProjectId[]
  name: string
  tokens: DesignTokens
}): Promise<number> {
  const bridge = getBridge()
  const name = args.name.trim()
  let saved = 0
  for (const id of args.projectIds) {
    const open = useProject.getState().project
    if (open?.id === id) {
      // The project is loaded (you came from it): change it through the store
      // so undo and autosave stay in step, then save straight away.
      const tokens = tuned(args.tokens, open.designSystem.tokens)
      const history = recordVersion(open.designSystem, tokens, {
        label: FINE_TUNED_LABEL,
        source: 'manual',
      })
      const st = useProject.getState()
      st.setTokens(tokens)
      st.updateDesignSystem(name ? { history, name } : { history })
      await bridge.projects.save(useProject.getState().project!)
      saved++
      continue
    }
    const p = await bridge.projects.load(id)
    if (!p) continue
    const tokens = tuned(args.tokens, p.designSystem.tokens)
    const history = recordVersion(p.designSystem, tokens, {
      label: FINE_TUNED_LABEL,
      source: 'manual',
    })
    const now = nowIso()
    await bridge.projects.save({
      ...p,
      designSystem: {
        ...p.designSystem,
        ...(name ? { name } : {}),
        tokens,
        history,
        updatedAt: now,
      },
      updatedAt: now,
    })
    saved++
  }
  return saved
}
