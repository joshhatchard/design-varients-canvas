import { beforeEach, describe, expect, it } from 'vitest'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { handleShortcutKey, perform } from './shortcut-actions'

beforeEach(() => {
  useProject.getState().close()
  useUI.getState().selectScreens([])
})

function setup() {
  const st = useProject.getState()
  st.newProject('Demo')
  const a = st.addScreen({ name: 'A', at: { x: 0, y: 0 } })
  const b = st.addScreen({ name: 'B', at: { x: 2000, y: 0 } })
  return { a, b }
}

describe('shortcut actions', () => {
  it('selects all, nudges and duplicates', () => {
    const { a, b } = setup()
    perform({ type: 'select-all' })
    expect(useUI.getState().selectedScreenIds).toEqual([a, b])
    perform({ type: 'nudge', dx: 10, dy: -1 })
    const frames = useProject.getState().project!.screens.map((s) => [s.frame.x, s.frame.y])
    expect(frames).toEqual([
      [10, -1],
      [2010, -1],
    ])
    perform({ type: 'duplicate' })
    expect(useProject.getState().project!.screens).toHaveLength(4)
    expect(useUI.getState().selectedScreenIds).toHaveLength(2)
    expect(useUI.getState().selectedScreenIds).not.toContain(a)
  })

  it('deletes selected screens but not while an element is selected', () => {
    const { a, b } = setup()
    useUI
      .getState()
      .selectElement({ screenId: a, variantId: 'var_x' as never, elementId: 'el_x' as never })
    expect(perform({ type: 'delete' })).toBe(false)
    expect(useProject.getState().project!.screens).toHaveLength(2)
    perform({ type: 'escape' })
    expect(useUI.getState().selectedElement).toBeNull()
    expect(useUI.getState().selectedScreenIds).toEqual([a])
    expect(perform({ type: 'delete' })).toBe(true)
    expect(useProject.getState().project!.screens.map((s) => s.id)).toEqual([b])
    expect(useUI.getState().selectedScreenIds).toEqual([])
  })

  it('escape clears the screen selection when no element is selected', () => {
    const { a } = setup()
    useUI.getState().selectScreens([a])
    perform({ type: 'escape' })
    expect(useUI.getState().selectedScreenIds).toEqual([])
  })
})

describe('batched edits and key handling', () => {
  it('deletes and nudges several screens as one undo step each', () => {
    const { a, b } = setup()
    useUI.getState().goProject()
    useUI.getState().selectScreens([a, b])
    perform({ type: 'nudge', dx: 1, dy: 0 })
    perform({ type: 'nudge', dx: 1, dy: 0 })
    perform({ type: 'undo' })
    expect(useProject.getState().project!.screens.map((s) => s.frame.x)).toEqual([0, 2000])
    useUI.getState().selectScreens([a, b])
    perform({ type: 'delete' })
    expect(useProject.getState().project!.screens).toHaveLength(0)
    perform({ type: 'undo' })
    expect(useProject.getState().project!.screens).toHaveLength(2)
  })

  it('handles forwarded keys only in a project', () => {
    setup()
    const key = (k: string, extra = {}) => ({
      key: k,
      code: '',
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      ...extra,
    })
    useUI.getState().goHome()
    expect(handleShortcutKey(key('h'))).toBe(false)
    expect(useUI.getState().tool).not.toBe('hand')
    useUI.getState().goProject()
    expect(handleShortcutKey(key('h'))).toBe(true)
    expect(useUI.getState().tool).toBe('hand')
    expect(handleShortcutKey(key('q'))).toBe(false)
    useUI.getState().setTool('move')
  })
})

describe('custom shortcuts', () => {
  it('uses Settings overrides for forwarded and window keys', async () => {
    const { useSettings } = await import('../../state/settings-store')
    setup()
    useUI.getState().goProject()
    const prev = useSettings.getState().settings
    useSettings.setState({ settings: { ...prev, shortcuts: { 'tool.hand': 'KeyJ' } } })
    const key = (k: string, code: string) => ({
      key: k,
      code,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
    })
    useUI.getState().setTool('move')
    expect(handleShortcutKey(key('h', 'KeyH'))).toBe(false)
    expect(useUI.getState().tool).toBe('move')
    useSettings.setState({ settings: prev })
  })
})
