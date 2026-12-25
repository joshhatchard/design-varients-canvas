import { describe, expect, it } from 'vitest'
import {
  MAX_ROUNDS,
  advance,
  answerFreeform,
  answerQuestions,
  createSession,
  engineDepth,
  sanitizeQuestions,
  skipRest,
} from './session'
import { PROJECT_QUESTIONS } from './questions'
import { fixedRunner, mockRunner } from './testing'

const project = () =>
  createSession({ kind: 'design-system', depth: 'standard', context: 'A new product' })

describe('interview session', () => {
  it('runs the project interview against the mock provider until it is done', async () => {
    const runner = mockRunner()
    let s = await advance(runner, project())
    expect(s.status).toBe('asking')
    expect(s.questions[0]!.question).toBe('What is the product called?')
    s = answerQuestions(s, { [s.questions[0]!.id]: 'Northwind' })
    s = await advance(runner, s)
    expect(s.questions[0]!.kind).toBe('multi')
    s = answerQuestions(s, { [s.questions[0]!.id]: ['Calm', 'Premium'] })
    s = await advance(runner, s)
    expect(s.status).toBe('done')
    expect(s.brief).toMatchObject({ productName: 'Mock' })
    expect(s.transcript).toEqual([
      { question: 'What is the product called?', answer: 'Northwind' },
      { question: 'How should it feel?', answer: 'Calm, Premium' },
    ])
  })

  it('blank answers take the suggestion', async () => {
    let s = await advance(mockRunner(), project())
    s = answerQuestions(s, {})
    expect(s.transcript[0]!.answer).toBe('Variant')
  })

  it('falls back to the built-in questions when the AI fails', async () => {
    const runner = fixedRunner(new Error('CLI not signed in'))
    let s = await advance(runner, project())
    expect(s.usedFallback).toBe(true)
    expect(s.questions[0]!.question).toBe(PROJECT_QUESTIONS[0]!.question)
    expect(s.questions[0]).not.toHaveProperty('field')
    s = answerQuestions(s, { [s.questions[0]!.id]: 'Northwind' })
    s = await advance(runner, s)
    expect(s.questions[0]!.question).toBe(PROJECT_QUESTIONS[1]!.question)
  })

  it('falls back when the AI returns something that is not JSON', async () => {
    const s = await advance(fixedRunner('Sure! What is your product?'), project())
    expect(s.usedFallback).toBe(true)
    expect(s.questions).toHaveLength(1)
  })

  it('stops after the round limit', async () => {
    const q = JSON.stringify({
      done: false,
      questions: [{ id: 'x', question: 'Again?', kind: 'text' }],
    })
    let s = createSession({ kind: 'page', depth: 'quick', context: 'Pricing page' })
    s = await advance(fixedRunner(q), s)
    expect(s.rounds).toBe(1)
    s = answerQuestions(s, { x: 'yes' })
    s = await advance(fixedRunner(q), s)
    expect(MAX_ROUNDS.page.quick).toBe(1)
    expect(s.status).toBe('done')
  })

  it('rethrows aborts instead of falling back', async () => {
    const ac = new AbortController()
    ac.abort()
    await expect(advance(fixedRunner('{}'), project(), ac.signal)).rejects.toThrow()
  })

  it('records a typed reply against all pending questions', async () => {
    let s = await advance(
      fixedRunner(
        JSON.stringify({
          done: false,
          questions: [
            { id: 'a', question: 'Who is it for?', kind: 'text' },
            { id: 'b', question: 'Tone?', kind: 'text' },
          ],
        }),
      ),
      project(),
    )
    s = answerFreeform(s, 'Designers, and keep it calm')
    expect(s.transcript).toEqual([
      { question: 'Who is it for? / Tone?', answer: 'Designers, and keep it calm' },
    ])
    expect(skipRest(s).status).toBe('done')
  })

  it('maps the depth setting: project long, page shorter, page off', () => {
    expect(engineDepth('design-system', 'off')).toBe('quick')
    expect(engineDepth('design-system', 'deep')).toBe('deep')
    expect(engineDepth('page', 'standard')).toBe('quick')
    expect(engineDepth('page', 'deep')).toBe('standard')
    expect(engineDepth('page', 'off')).toBeNull()
  })
})

describe('sanitizeQuestions', () => {
  it('drops junk, repeats and bad kinds', () => {
    const out = sanitizeQuestions(
      [
        null,
        { question: '' },
        { id: 'a', question: 'Asked before?', kind: 'text' },
        { id: 'b', question: 'Pick one', kind: 'single', options: [] },
        { id: 'b', question: 'Style?', kind: 'weird', options: ['A', 2, 'B'] },
      ],
      [{ question: 'Asked before?', answer: 'x' }],
    )
    expect(out).toEqual([
      expect.objectContaining({ id: 'b', question: 'Pick one', kind: 'text' }),
      expect.objectContaining({
        id: 'b_',
        question: 'Style?',
        kind: 'single',
        options: ['A', 'B'],
      }),
    ])
    expect(sanitizeQuestions('nope', [])).toEqual([])
  })
})
