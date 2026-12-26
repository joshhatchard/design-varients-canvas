import { describe, expect, it } from 'vitest'
import { detectPageRequest, helpText, pageName, parseSlashCommand } from './commands'

describe('detectPageRequest', () => {
  it.each([
    ['Add a pricing page', 'Pricing'],
    ['add a landing page for a design tool', 'Landing'],
    ['Create a sign up screen with Google login', 'Sign up'],
    ['can you design another dashboard page?', 'Dashboard'],
    ['make a new about us page', 'About us'],
    ['please build an onboarding view', 'Onboarding'],
    ['create new settings page', 'Settings'],
  ])('%s → %s', (text, name) => {
    expect(detectPageRequest(text)).toEqual({ name, request: text })
  })

  it.each([
    'make the pricing page darker',
    'add a hero to the pricing page',
    'design the pricing page',
    'what should go on a pricing page?',
    'add a testimonials section',
    'add a really very long winded complicated thing page',
    'add a pricing page darker blue',
  ])('ignores %s', (text) => {
    expect(detectPageRequest(text)).toBeNull()
  })
})

describe('parseSlashCommand', () => {
  it('parses /page with a description', () => {
    expect(parseSlashCommand('/page Pricing: three plans and an FAQ')).toEqual({
      kind: 'add-page',
      name: 'Pricing',
      request: 'Pricing page: three plans and an FAQ',
    })
    expect(parseSlashCommand('/page sign up - with Google')).toMatchObject({
      name: 'Sign up',
      request: 'Sign up page: with Google',
    })
    expect(parseSlashCommand('/page Checkout')).toMatchObject({ name: 'Checkout' })
    expect(parseSlashCommand('/page')).toEqual({ kind: 'unknown', command: 'page' })
  })

  it('parses /system with a section alias', () => {
    expect(parseSlashCommand('/system colours warmer and softer')).toEqual({
      kind: 'system',
      section: 'colors',
      request: 'warmer and softer',
    })
    expect(parseSlashCommand('/system more playful')).toEqual({
      kind: 'system',
      section: null,
      request: 'more playful',
    })
  })

  it('parses /flow for microflows', () => {
    expect(parseSlashCommand('/flow a menu that opens from the avatar')).toEqual({
      kind: 'microflow',
      request: 'a menu that opens from the avatar',
    })
    expect(parseSlashCommand('/ways')).toEqual({ kind: 'microflow', request: '' })
    expect(helpText()).toContain('/flow')
  })

  it('parses the rest', () => {
    expect(parseSlashCommand('/variants bolder')).toEqual({ kind: 'variants', request: 'bolder' })
    expect(parseSlashCommand('/edit shorter heading')).toEqual({
      kind: 'edit',
      request: 'shorter heading',
    })
    expect(parseSlashCommand('/interview')).toEqual({ kind: 'interview' })
    expect(parseSlashCommand('/help')).toEqual({ kind: 'help' })
    expect(parseSlashCommand('/nope')).toEqual({ kind: 'unknown', command: 'nope' })
    expect(parseSlashCommand('not a command')).toBeNull()
  })

  it('formats names and help', () => {
    expect(pageName('  pricing!! ')).toBe('Pricing')
    expect(pageName('')).toBe('New page')
    expect(helpText()).toContain('/page')
  })
})
