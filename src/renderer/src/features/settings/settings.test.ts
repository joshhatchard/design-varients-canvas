import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/types'
import { normalizeSettings } from '../../state/settings-store'
import { ACCENTS, appearanceFor, applyAppearance } from './appearance'
import { exportFileName } from './export-naming'
import { formatDuration, testProvider } from './provider-test'
import { settingsForExport } from './settings-file'
import {
  bindingFromEvent,
  commandForEvent,
  findConflicts,
  matchesBinding,
  normalizeBinding,
  resolveShortcuts,
  SHORTCUTS,
  resolveShortcutWithOverrides,
  withShortcut,
} from './shortcuts'
import { createFakeBridge } from './test-utils'

const key = (
  k: string,
  code: string,
  mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {},
) => ({ key: k, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods })

describe('normalizeSettings', () => {
  it('fills missing nested fields from defaults', () => {
    const s = normalizeSettings({
      variantCount: 5,
      canvas: { showGrid: false } as never,
      export: { format: 'html' },
    })
    expect(s.variantCount).toBe(5)
    expect(s.canvas).toEqual({ ...DEFAULT_SETTINGS.canvas, showGrid: false })
    expect(s.export).toEqual({ ...DEFAULT_SETTINGS.export, format: 'html' })
    expect(s.providers.anthropic.model).toBe(DEFAULT_SETTINGS.providers.anthropic.model)
    expect(s.ui).toEqual(DEFAULT_SETTINGS.ui)
  })
  it('clamps numbers and handles nothing stored', () => {
    expect(normalizeSettings({ variantCount: 40, maxConcurrency: 0 }).variantCount).toBe(8)
    expect(normalizeSettings({ maxConcurrency: 0 }).maxConcurrency).toBe(1)
    expect(normalizeSettings(null)).toEqual(normalizeSettings(DEFAULT_SETTINGS))
  })
  it('drops a fallback that equals the main engine', () => {
    expect(
      normalizeSettings({ provider: 'codex', fallbackProvider: 'codex' }).fallbackProvider,
    ).toBeUndefined()
    expect(
      normalizeSettings({ provider: 'claude-code', fallbackProvider: 'anthropic' })
        .fallbackProvider,
    ).toBe('anthropic')
  })
  it('keeps the API key', () => {
    const s = normalizeSettings({
      providers: { ...DEFAULT_SETTINGS.providers, anthropic: { apiKey: 'k', model: 'm' } },
    })
    expect(s.providers.anthropic).toEqual({ apiKey: 'k', model: 'm' })
  })
})

describe('shortcuts', () => {
  it('ids are unique and defaults never clash', () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length)
    expect(findConflicts(resolveShortcuts({})).size).toBe(0)
  })
  it('normalizes bindings', () => {
    expect(normalizeBinding('Shift+Mod+K')).toBe('mod+shift+k')
    expect(normalizeBinding('mod++')).toBe('mod+plus')
  })
  it('reads events per OS', () => {
    expect(bindingFromEvent(key('k', 'KeyK', { metaKey: true }), 'mac')).toBe('mod+k')
    expect(bindingFromEvent(key('k', 'KeyK', { ctrlKey: true }), 'other')).toBe('mod+k')
    expect(bindingFromEvent(key('k', 'KeyK', { ctrlKey: true }), 'mac')).toBe('ctrl+k')
    expect(bindingFromEvent(key('!', 'Digit1', { shiftKey: true }), 'mac')).toBe('shift+1')
    expect(bindingFromEvent(key('˚', 'KeyK', { altKey: true }), 'mac')).toBe('alt+k')
    expect(bindingFromEvent(key('Shift', 'ShiftLeft', { shiftKey: true }), 'mac')).toBeNull()
    expect(bindingFromEvent(key(',', 'Comma', { metaKey: true }), 'mac')).toBe('mod+,')
  })
  it('matches commands with overrides', () => {
    expect(matchesBinding(key(',', 'Comma', { metaKey: true }), 'mod+,', 'mac')).toBe(true)
    expect(commandForEvent(key('k', 'KeyK', { metaKey: true }), {}, 'mac')).toBe('ai.focusChat')
    const o = withShortcut({}, 'ai.focusChat', 'mod+j')
    expect(commandForEvent(key('k', 'KeyK', { metaKey: true }), o, 'mac')).toBeNull()
    expect(commandForEvent(key('j', 'KeyJ', { metaKey: true }), o, 'mac')).toBe('ai.focusChat')
  })
  it('drops overrides equal to the default and supports unbinding', () => {
    expect(withShortcut({ 'tool.move': 'm' }, 'tool.move', 'v')).toEqual({})
    expect(withShortcut({}, 'tool.move', '')).toEqual({ 'tool.move': '' })
    expect(resolveShortcuts({ 'tool.move': '' })['tool.move']).toBe('')
    expect(withShortcut({ 'tool.move': 'm' }, 'tool.move', null)).toEqual({})
  })
  it('matches the canvas key map with no overrides', () => {
    expect(resolveShortcutWithOverrides(key('y', 'KeyY', { metaKey: true }), {}, 'mac')).toEqual({
      type: 'redo',
    })
    expect(resolveShortcutWithOverrides(key('ArrowLeft', 'ArrowLeft'), undefined, 'mac')).toEqual({
      type: 'nudge',
      dx: -1,
      dy: 0,
    })
  })
  it('covers the rulers toggle', () => {
    expect(resolveShortcutWithOverrides(key('R', 'KeyR', { shiftKey: true }), {}, 'mac')).toEqual({
      type: 'toggle-rulers',
    })
    const o = withShortcut({}, 'view.toggleRulers', 'mod+shift+r')
    expect(resolveShortcutWithOverrides(key('R', 'KeyR', { shiftKey: true }), o, 'mac')).toBeNull()
  })
  it('honours rebinding and frees the old key', () => {
    const o = withShortcut({}, 'tool.hand', 'space')
    expect(resolveShortcutWithOverrides(key(' ', 'Space'), o, 'mac')).toEqual({
      type: 'tool',
      tool: 'hand',
    })
    expect(resolveShortcutWithOverrides(key('h', 'KeyH'), o, 'mac')).toBeNull()
    expect(resolveShortcutWithOverrides(key('v', 'KeyV'), o, 'mac')).toEqual({
      type: 'tool',
      tool: 'move',
    })
    const unbound = withShortcut({}, 'edit.delete', '')
    expect(resolveShortcutWithOverrides(key('Backspace', 'Backspace'), unbound, 'mac')).toBeNull()
  })
  it('finds clashes', () => {
    const r = resolveShortcuts(withShortcut({}, 'tool.hand', 'v'))
    expect(findConflicts(r).get('v')).toEqual(['tool.move', 'tool.hand'])
  })
})

describe('testProvider', () => {
  const settings = structuredClone(DEFAULT_SETTINGS)
  it('passes for a working engine', async () => {
    let t = 0
    const r = await testProvider(createFakeBridge(), 'mock', settings, { now: () => (t += 250) })
    expect(r.ok).toBe(true)
    expect(r.reply).toBeTruthy()
    expect(r.ms).toBe(250)
  })
  it('explains an engine that is not set up, without running it', async () => {
    const r = await testProvider(createFakeBridge(), 'codex', settings)
    expect(r).toMatchObject({ ok: false, ms: 0, error: 'codex is not installed.' })
  })
  it('reports run errors', async () => {
    const bridge = createFakeBridge({ statuses: { 'claude-code': { available: true } } })
    const r = await testProvider(bridge, 'claude-code', settings)
    expect(r).toMatchObject({ ok: false, error: 'Engine failed to start' })
  })
  it('times out and cancels', async () => {
    const bridge = createFakeBridge({ statuses: { codex: { available: true } } })
    const cancelled: string[] = []
    bridge.ai.run = () => new Promise(() => {})
    bridge.ai.cancel = async (id) => void cancelled.push(id)
    const r = await testProvider(bridge, 'codex', settings, { timeoutMs: 10 })
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/No answer/)
    expect(cancelled).toHaveLength(1)
  })
  it("uses the bridge's own test when it has one", async () => {
    const bridge = createFakeBridge({
      statuses: { 'claude-code': { available: true, version: '2.1' } },
    })
    bridge.ai.test = async (id) => ({
      id,
      ok: false,
      message: 'Sign in with claude login.',
      errorKind: 'signed-out',
    })
    const r = await testProvider(bridge, 'claude-code', settings)
    expect(r).toMatchObject({ ok: false, error: 'Sign in with claude login.' })
    bridge.ai.test = async (id) => ({ id, ok: true, message: 'Claude Code works.', latencyMs: 900 })
    const ok = await testProvider(bridge, 'claude-code', settings)
    expect(ok).toMatchObject({ ok: true, ms: 900, status: { available: true, version: '2.1' } })
  })
  it('formats durations', () => {
    expect(formatDuration(640)).toBe('640 ms')
    expect(formatDuration(1234)).toBe('1.2 s')
  })
})

describe('appearance', () => {
  it('only overrides the accent when it is not the default blue', () => {
    expect(appearanceFor({ accent: 'blue' }, true).vars['--color-brand']).toBeNull()
    const v = appearanceFor({ accent: 'violet' }, true).vars
    expect(v['--color-brand']).toBe(ACCENTS.violet.dark)
    expect(appearanceFor({ accent: 'violet' }, false).vars['--color-brand']).toBe(
      ACCENTS.violet.light,
    )
    expect(appearanceFor({ accent: 'yellow' }, true).vars['--color-brand-ink']).toBe('#1a1a1a')
  })
  it('sets data attributes and removes them again', () => {
    const el = document.createElement('div')
    applyAppearance(
      el,
      appearanceFor({ density: 'comfortable', reduceMotion: true, accent: 'green' }, true),
    )
    expect(el.getAttribute('data-density')).toBe('comfortable')
    expect(el.getAttribute('data-reduce-motion')).toBe('true')
    expect(el.style.getPropertyValue('--color-brand')).toBe(ACCENTS.green.dark)
    applyAppearance(el, appearanceFor({}, true))
    expect(el.hasAttribute('data-density')).toBe(false)
    expect(el.style.getPropertyValue('--color-brand')).toBe('')
  })
  it('clamps the generation timeout', () => {
    expect(normalizeSettings({ generationTimeoutSec: 99999 }).generationTimeoutSec).toBe(3600)
    expect(normalizeSettings({}).generationTimeoutSec).toBe(300)
  })
})

describe('export helpers', () => {
  it('names files', () => {
    expect(exportFileName('Landing page')).toBe('LandingPage.tsx')
    expect(exportFileName('Landing page', 'kebab')).toBe('landing-page.tsx')
    expect(exportFileName('  Pricing / Plans! ', 'kebab', 'html')).toBe('pricing-plans.html')
    expect(exportFileName('???')).toBe('Screen.tsx')
  })
  it('strips the API key from exported settings', () => {
    const s = normalizeSettings({
      providers: { ...DEFAULT_SETTINGS.providers, anthropic: { apiKey: 'secret', model: 'm' } },
    })
    expect(JSON.stringify(settingsForExport(s))).not.toContain('secret')
    expect(s.providers.anthropic.apiKey).toBe('secret')
  })
})
