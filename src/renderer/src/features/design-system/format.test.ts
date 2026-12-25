import { describe, expect, it } from 'vitest'
import { editorRightInset, timeAgo } from './format'

describe('editorRightInset', () => {
  it('leaves room for a floating chat panel and its inset', () => {
    expect(editorRightInset({ inPanel: false, docked: false, rightWidth: 320 })).toBe(336)
  })
  it('sits flush against a docked panel', () => {
    expect(editorRightInset({ inPanel: false, docked: true, rightWidth: 320 })).toBe(321)
  })
  it('covers the full width from the panel fallback host', () => {
    expect(editorRightInset({ inPanel: true, docked: false, rightWidth: 320 })).toBe(0)
  })
})

describe('timeAgo', () => {
  it('formats recent times', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    expect(timeAgo('2026-12-25T11:59:50Z', now)).toBe('just now')
    expect(timeAgo('2026-12-25T11:55:00Z', now)).toBe('5m ago')
    expect(timeAgo('2026-12-25T09:00:00Z', now)).toBe('3h ago')
  })
})
