import { describe, expect, it } from 'vitest'
import { EMPTY_BRIEF } from '@shared/design-system/defaults'
import { list, toDesignBrief, toPageBrief } from './briefs'
import { PROJECT_QUESTIONS, pageQuestions, suggestSections } from './questions'

describe('briefs', () => {
  it('splits lists and drops "none"', () => {
    expect(list('Linear, Stripe\nNotion, none')).toEqual(['Linear', 'Stripe', 'Notion'])
    expect(list(['a', 3, ' b '])).toEqual(['a', 'b'])
    expect(list(undefined)).toEqual([])
  })

  it('prefers the model brief and keeps every answer', () => {
    const b = toDesignBrief(
      { productName: 'Northwind', personality: 'calm, premium', references: ['Linear'] },
      [{ question: 'Anything else?', answer: 'Dark mode first' }],
      EMPTY_BRIEF,
    )
    expect(b.productName).toBe('Northwind')
    expect(b.personality).toEqual(['calm', 'premium'])
    expect(b.references).toEqual(['Linear'])
    expect(b.answers['Anything else?']).toBe('Dark mode first')
  })

  it('builds the design brief from bank answers when the model sent none', () => {
    const q = (i: number) => PROJECT_QUESTIONS[i]!.question
    const b = toDesignBrief(
      undefined,
      [
        { question: q(0), answer: 'Northwind' },
        { question: q(1), answer: 'A shared inbox' },
        { question: q(3), answer: 'Calm, Friendly' },
        { question: q(5), answer: 'neon' },
      ],
      EMPTY_BRIEF,
    )
    expect(b).toMatchObject({
      productName: 'Northwind',
      productDescription: 'A shared inbox',
      personality: ['Calm', 'Friendly'],
      avoid: ['neon'],
    })
  })

  it('builds a page brief from bank answers, falling back to the request', () => {
    const qs = pageQuestions('Pricing', 'add a pricing page')
    const b = toPageBrief(
      null,
      [
        { question: qs[1]!.question, answer: 'Plan cards, FAQ' },
        { question: qs[2]!.question, answer: 'Free, Pro $12' },
        { question: 'Monthly or yearly toggle?', answer: 'Yes' },
      ],
      { pageName: 'Pricing', request: 'add a pricing page' },
    )
    expect(b).toEqual({
      purpose: 'add a pricing page',
      sections: ['Plan cards', 'FAQ'],
      content: { Content: 'Free, Pro $12' },
      notes: 'Monthly or yearly toggle? Yes',
    })
  })

  it('coerces a loose model page brief', () => {
    const b = toPageBrief(
      { purpose: 'Convert', sections: 'Hero, Plans', content: { plans: ['Free', 'Pro'], x: 1 } },
      [],
      { pageName: 'Pricing', request: 'r' },
    )
    expect(b).toEqual({
      purpose: 'Convert',
      sections: ['Hero', 'Plans'],
      content: { plans: 'Free, Pro' },
      notes: undefined,
    })
  })

  it('suggests sections by page type', () => {
    expect(suggestSections('Pricing')).toContain('Plan cards')
    expect(suggestSections('Thing', 'a login screen')).toContain('Social sign-in')
    expect(suggestSections('Zebra')).toEqual(['Header', 'Main content', 'Call to action', 'Footer'])
  })
})
