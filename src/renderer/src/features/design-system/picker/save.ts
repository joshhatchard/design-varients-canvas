import { createDesignSystem, EMPTY_BRIEF } from '@shared/design-system/defaults'
import { recordVersion } from '@shared/design-system/history'
import { normalizeTokens } from '@shared/design-system/normalize'
import { nowIso } from '@shared/ids'
import type { DesignBrief, DesignTokens, Project, ProjectId } from '@shared/types'
import { getBridge } from '../../../platform'
import { useProject } from '../../../state/project-store'
import { FINE_TUNED_LABEL } from '../../home/design-systems'
import { projectFromDesignSystem } from '../../home/project-actions'

/**
 * Saving from the fine-tune view. Design systems live inside projects, so:
 *  - a new system becomes a new (empty) project carrying it, which is what
 *    shows up as its card on home and what "start designing" opens;
 *  - an existing system is written to every project that uses it, with a
 *    version in each project's history so it can be rolled back.
 */

export async function saveNewSystem(args: {
  name: string
  tokens: DesignTokens
  brief?: Partial<DesignBrief>
}): Promise<Project> {
  const name = args.name.trim() || 'Untitled system'
  const ds = {
    ...createDesignSystem(name),
    tokens: normalizeTokens(args.tokens),
    brief: { ...structuredClone(EMPTY_BRIEF), productName: name, ...args.brief },
  }
  const p = projectFromDesignSystem(ds, name)
  p.designSystem.name = name
  await getBridge().projects.save(p)
  return p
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
