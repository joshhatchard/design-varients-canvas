import { describe, expect, it } from 'vitest'
import { parseElements, parseJson, parseScreens } from './parse'

describe('parse', () => {
  it('parses complete and streaming screens', () => {
    const text =
      'Sure!\n<screen name="Bold" rationale="Big type"><main>a</main></screen>\n<screen name="Calm"><main>b'
    const s = parseScreens(text)
    expect(s).toHaveLength(2)
    expect(s[0]).toMatchObject({
      name: 'Bold',
      rationale: 'Big type',
      html: '<main>a</main>',
      complete: true,
    })
    expect(s[1]).toMatchObject({ name: 'Calm', complete: false })
  })

  it('parses element blocks', () => {
    expect(parseElements('<element name="x"><button>Hi</button></element>')[0]?.html).toBe(
      '<button>Hi</button>',
    )
  })

  it('parses fenced json', () => {
    expect(parseJson<{ a: number }>('here:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 })
  })
})
