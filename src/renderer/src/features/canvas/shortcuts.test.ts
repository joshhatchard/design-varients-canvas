import { describe, expect, it } from 'vitest'
import { resolveShortcut, type KeyLike } from './shortcuts'

const k = (key: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  key,
  code: '',
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...extra,
})

describe('resolveShortcut', () => {
  it('maps tools', () => {
    expect(resolveShortcut(k('v'))).toEqual({ type: 'tool', tool: 'move' })
    expect(resolveShortcut(k('H'))).toEqual({ type: 'tool', tool: 'hand' })
    expect(resolveShortcut(k('o'))).toEqual({ type: 'tool', tool: 'ellipse' })
    expect(resolveShortcut(k('t'))).toEqual({ type: 'tool', tool: 'text' })
  })
  it('maps zoom keys', () => {
    expect(resolveShortcut(k('!', { shiftKey: true, code: 'Digit1' }))?.type).toBe('zoom-fit')
    expect(resolveShortcut(k('@', { shiftKey: true, code: 'Digit2' }))?.type).toBe('zoom-selection')
    expect(resolveShortcut(k('=', { metaKey: true }))?.type).toBe('zoom-in')
    expect(resolveShortcut(k('-', { ctrlKey: true }))?.type).toBe('zoom-out')
    expect(resolveShortcut(k('0', { metaKey: true }))).toEqual({ type: 'zoom-to', zoom: 1 })
    expect(resolveShortcut(k(')', { shiftKey: true, code: 'Digit0' }))).toEqual({
      type: 'zoom-to',
      zoom: 1,
    })
  })
  it('maps editing keys', () => {
    expect(resolveShortcut(k('a', { metaKey: true }))?.type).toBe('select-all')
    expect(resolveShortcut(k('d', { ctrlKey: true }))?.type).toBe('duplicate')
    expect(resolveShortcut(k('c', { metaKey: true }))?.type).toBe('copy')
    expect(resolveShortcut(k('v', { ctrlKey: true }))?.type).toBe('paste')
    expect(resolveShortcut(k('Backspace'))?.type).toBe('delete')
    expect(resolveShortcut(k('Delete'))?.type).toBe('delete')
    expect(resolveShortcut(k('ArrowLeft'))).toEqual({ type: 'nudge', dx: -1, dy: 0 })
    expect(resolveShortcut(k('ArrowDown', { shiftKey: true }))).toEqual({
      type: 'nudge',
      dx: 0,
      dy: 10,
    })
    expect(resolveShortcut(k('Escape'))?.type).toBe('escape')
  })
  it('maps the rulers toggle', () => {
    expect(resolveShortcut(k('R', { shiftKey: true, code: 'KeyR' }))?.type).toBe('toggle-rulers')
    expect(resolveShortcut(k('r'))).toEqual({ type: 'tool', tool: 'rect' })
  })
  it('maps undo and redo', () => {
    expect(resolveShortcut(k('z', { metaKey: true }))?.type).toBe('undo')
    expect(resolveShortcut(k('Z', { metaKey: true, shiftKey: true }))?.type).toBe('redo')
    expect(resolveShortcut(k('y', { ctrlKey: true }))?.type).toBe('redo')
  })
  it('maps app keys and ignores the rest', () => {
    expect(resolveShortcut(k(',', { metaKey: true }))?.type).toBe('settings')
    expect(resolveShortcut(k('k', { metaKey: true }))?.type).toBe('chat')
    expect(resolveShortcut(k('\\', { metaKey: true }))?.type).toBe('toggle-left-panel')
    expect(resolveShortcut(k('V', { metaKey: true, shiftKey: true }))).toBeNull()
    expect(resolveShortcut(k('v', { altKey: true }))).toBeNull()
    expect(resolveShortcut(k('q'))).toBeNull()
  })
})
