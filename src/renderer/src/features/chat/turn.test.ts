import { describe, expect, it } from 'vitest'
import type { Screen } from '@shared/types'
import { createEmptyProject } from '../../state/project-store'
import { chatTurnPrompt, parseTurn, toIntent, visibleReply } from './turn'

describe('chat turn parsing', () => {
  it('splits prose and action', () => {
    const t = parseTurn(
      'Sure, a pricing page with three tiers.\n<action>{"kind":"add-screen","name":"Pricing","request":"three tiers"}</action>',
    )
    expect(t.reply).toBe('Sure, a pricing page with three tiers.')
    expect(t.action).toEqual({ kind: 'add-screen', name: 'Pricing', request: 'three tiers' })
  })

  it('treats plain prose as a reply', () => {
    expect(parseTurn('Pricing pages usually lead with plans.')).toEqual({
      reply: 'Pricing pages usually lead with plans.',
      action: null,
    })
  })

  it('accepts a bare classifier-style intent', () => {
    expect(parseTurn('{"kind":"reply","text":"Hi!"}')).toEqual({ reply: 'Hi!', action: null })
    expect(
      parseTurn('```json\n{"kind":"element-variants","request":"rounder"}\n```').action,
    ).toEqual({ kind: 'element-variants', request: 'rounder' })
  })

  it('ignores a broken or unknown action', () => {
    expect(parseTurn('Ok.<action>{nope</action>')).toEqual({ reply: 'Ok.', action: null })
    expect(parseTurn('Ok.<action>{"kind":"delete-all"}</action>').action).toBeNull()
    expect(toIntent({ kind: 'add-screen' })).toBeNull()
    expect(toIntent({ kind: 'design-system', section: 'bogus', request: 'x' })).toEqual({
      kind: 'design-system',
      section: null,
      request: 'x',
    })
  })

  it('hides the action tag while streaming', () => {
    expect(visibleReply('Making it bolder.\n<act')).toBe('Making it bolder.')
    expect(visibleReply('Making it bolder.\n<action>{"kind":')).toBe('Making it bolder.')
    expect(visibleReply('Making it')).toBe('Making it')
  })

  it('never shows bare JSON, whole or cut off by Stop', () => {
    expect(visibleReply('{"kind":"element-variants","req')).toBe('')
    expect(visibleReply('```json\n{')).toBe('')
    expect(visibleReply('On it.\n{"kind":"element-var')).toBe('On it.')
    expect(parseTurn('On it.\n{"kind":"element-variants","request":"rounder"}')).toEqual({
      reply: 'On it.',
      action: { kind: 'element-variants', request: 'rounder' },
    })
    const broken = parseTurn('{"variants":[{"name":"Bold"')
    expect(broken.action).toBeNull()
    expect(broken.reply).toMatch(/Try again/)
  })

  it('builds a prompt with history, selection and screens', () => {
    const p = createEmptyProject('Demo')
    const prompt = chatTurnPrompt({
      project: {
        ...p,
        screens: [{ id: 'scr_1', name: 'Home', device: 'desktop' } as unknown as Screen],
      },
      history: [
        {
          id: 'msg_1',
          role: 'user',
          content: 'hello',
          context: { kind: 'project' },
          createdAt: '',
        },
      ],
      message: 'make it bolder',
      selection: 'screen "Home" (scr_1)',
      imageCount: 2,
    })
    expect(prompt.system).toContain('"Home" (id scr_1, desktop)')
    expect(prompt.prompt).toContain('User: hello')
    expect(prompt.prompt).toContain('2 reference images')
    expect(prompt.prompt).toContain('User: make it bolder')
    // Must not trip the mock provider's other prompt contracts.
    expect(prompt.prompt).not.toMatch(/<screen name=|<element name=|Asked so far|Classify as json/)
  })
})
