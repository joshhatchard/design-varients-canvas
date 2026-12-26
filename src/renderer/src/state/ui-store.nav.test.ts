import { beforeEach, describe, expect, it } from 'vitest'
import { useUI } from './ui-store'

beforeEach(() => useUI.setState({ route: { name: 'home' }, designSystem: { open: false } }))

describe('navigation', () => {
  it('closing a design system opened from home goes back home', () => {
    useUI.getState().goProject()
    useUI.getState().openDesignSystem(undefined, 'home')
    useUI.getState().closeDesignSystem()
    expect(useUI.getState().route.name).toBe('home')
    expect(useUI.getState().designSystem.open).toBe(false)
  })

  it('closing one opened in a project stays on the canvas', () => {
    useUI.getState().goProject()
    useUI.getState().openDesignSystem('colors')
    useUI.getState().closeDesignSystem()
    expect(useUI.getState().route.name).toBe('project')
  })

  it('going home closes the editor, and home remembers its section', () => {
    useUI.getState().goProject()
    useUI.getState().setHomeSection('systems')
    useUI.getState().openDesignSystem()
    useUI.getState().goHome()
    expect(useUI.getState().designSystem.open).toBe(false)
    expect(useUI.getState().homeSection).toBe('systems')
  })
})
