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

describe('undo / redo', () => {
  it('undoes and redoes user actions but not streaming updates', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    const a = st.addScreen({ name: 'Landing' })
    st.updateScreen(a, { name: 'Home' })
    const { variantIds } = st.startVariantGroup({
      screenId: a,
      scope: { kind: 'screen' },
      prompt: 'x',
      count: 2,
      source: () => ({ kind: 'generate', prompt: 'x' }),
    })
    st.updateVariant(a, variantIds[0]!, { status: 'ready', html: '<main></main>' })
    const pastBefore = useProject.getState().past.length
    expect(pastBefore).toBe(3)

    st.undo() // undo the variant group (streaming update is folded into it)
    expect(useProject.getState().project!.screens[0]!.variantGroups).toHaveLength(0)
    st.undo()
    expect(useProject.getState().project!.screens[0]!.name).toBe('Landing')
    st.redo()
    expect(useProject.getState().project!.screens[0]!.name).toBe('Home')
  })

  it('coalesces rapid drags into one step', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    const a = st.addScreen({ name: 'A' })
    for (let i = 0; i < 10; i++) {
      const f = useProject.getState().project!.screens[0]!.frame
      st.updateScreen(a, { frame: { ...f, x: f.x + 10 } })
    }
    expect(useProject.getState().past).toHaveLength(2)
    st.undo()
    expect(useProject.getState().project!.screens[0]!.frame.x).toBe(0)
  })
})

describe('batch screen actions', () => {
  it('moves and removes several screens as one undo step each', () => {
    const st = useProject.getState()
    st.newProject('Demo')
    const a = st.addScreen({ name: 'A' })
    const b = st.addScreen({ name: 'B' })
    const before = useProject.getState().past.length
    for (let i = 1; i <= 5; i++)
      st.moveScreens([
        { id: a, x: i * 10, y: 0 },
        { id: b, x: 2000 + i * 10, y: 0 },
      ])
    expect(useProject.getState().past.length).toBe(before + 1)
    expect(useProject.getState().project!.screens.map((s) => s.frame.x)).toEqual([50, 2050])
    st.removeScreens([a, b])
    expect(useProject.getState().project!.screens).toHaveLength(0)
    st.undo()
    expect(useProject.getState().project!.screens).toHaveLength(2)
    st.undo()
    expect(useProject.getState().project!.screens[0]!.frame.x).toBe(0)
  })
})
