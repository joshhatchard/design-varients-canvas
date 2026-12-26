import { describe, expect, it } from 'vitest'
import { DV_ACTION_PATTERN, isAllowedDvAttr, parseDvActions } from './vocabulary'

describe('microflow vocabulary', () => {
  it('parses one or more actions', () => {
    expect(parseDvActions('toggle:menu')).toEqual([{ verb: 'toggle', name: 'menu' }])
    expect(parseDvActions('select:tabs hide:menu')).toEqual([
      { verb: 'select', name: 'tabs' },
      { verb: 'hide', name: 'menu' },
    ])
  })

  it('rejects anything outside the pattern', () => {
    for (const bad of [
      '',
      'run:x',
      'toggle:',
      'toggle:Menu',
      'toggle:1a',
      'toggle: menu',
      'toggle:a  hide:b',
    ])
      expect(parseDvActions(bad)).toEqual([])
    expect(DV_ACTION_PATTERN.test(`toggle:${'a'.repeat(33)}`)).toBe(false)
  })

  it('checks each attribute by name', () => {
    expect(isAllowedDvAttr('data-dv-name', 'plan-details')).toBe(true)
    expect(isAllowedDvAttr('data-dv-state', 'open')).toBe(true)
    expect(isAllowedDvAttr('data-dv-state', 'opened')).toBe(false)
    expect(isAllowedDvAttr('data-dv-id', 'el_x')).toBe(true)
    expect(isAllowedDvAttr('data-dv-other', 'x')).toBe(false)
  })
})
