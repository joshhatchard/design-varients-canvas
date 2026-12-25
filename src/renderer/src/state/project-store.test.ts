import { beforeEach, describe, expect, it } from 'vitest'
import { currentVariant, useProject } from './project-store'

beforeEach(() => useProject.getState().close())

describe('project store', () => {
  it('creates screens, groups and picks variants', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    const a = st.addScreen({ name: 'Landing' })
    const b = st.addScreen({ name: 'Pricing' })
    const screens = useProject.getState().project!.screens
    expect(screens).toHaveLength(2)
    expect(screens[1]!.frame.x).toBeGreaterThan(screens[0]!.frame.width)

    const { groupId, variantIds } = st.startVariantGroup({
      screenId: a,
      scope: { kind: 'screen' },
      prompt: 'hero',
      count: 3,
      source: () => ({ kind: 'generate', prompt: 'hero' }),
    })
    expect(variantIds).toHaveLength(3)
    st.updateVariant(a, variantIds[1]!, { html: '<main></main>', status: 'ready' })
    st.pickVariant(a, groupId, variantIds[1]!)
    const screen = useProject.getState().project!.screens.find((s) => s.id === a)
    expect(currentVariant(screen)?.id).toBe(variantIds[1])
    expect(screen!.variantGroups[0]!.status).toBe('resolved')
    expect(b).toMatch(/^scr_/)
  })
})
