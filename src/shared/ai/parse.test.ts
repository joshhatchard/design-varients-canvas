import { describe, expect, it } from 'vitest'
import {
  parseElements,
  parseJson,
  parseLooseHtml,
  parseScreens,
  readAttr,
  sanitizeModelHtml,
  trimPartialMarkup,
} from './parse'

describe('parseScreens', () => {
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
    expect(s[1]).toMatchObject({ name: 'Calm', html: '<main>b', complete: false })
  })

  it('cuts a half-written tag at the end of a stream', () => {
    const s = parseScreens('<screen name="A"><main class="p-4"><h1 class="text-')[0]!
    expect(s.html).toBe('<main class="p-4">')
    expect(s.complete).toBe(false)
  })

  it('cuts a half-written entity and comment', () => {
    expect(trimPartialMarkup('<p>Tom &am')).toBe('<p>Tom ')
    expect(trimPartialMarkup('<div><!-- note')).toBe('<div>')
  })

  it('shows nothing while the opening tag is still streaming', () => {
    expect(parseScreens('Here you go: <screen name="Bo')).toEqual([])
  })

  it('reads single-quoted attributes and entities', () => {
    const s = parseScreens(
      `<screen name='Calm &amp; quiet' rationale="It&#39;s airy"><main/></screen>`,
    )[0]!
    expect(s.name).toBe('Calm & quiet')
    expect(s.rationale).toBe("It's airy")
  })

  it('strips markdown fences inside the block', () => {
    const s = parseScreens('<screen name="x">\n```html\n<main>hi</main>\n```\n</screen>')[0]!
    expect(s.html).toBe('<main>hi</main>')
  })

  it('removes scripts and event handlers', () => {
    const s = parseScreens(
      '<screen name="x"><main onclick="steal()"><script>alert(1)</script><a href="javascript:evil()">x</a><iframe src="https://x"></iframe></main></screen>',
    )[0]!
    expect(s.html).not.toMatch(/script|onclick|javascript|iframe/i)
    expect(s.html).toContain('<a href="#">x</a>')
  })
})

describe('parseElements', () => {
  it('parses element blocks', () => {
    expect(parseElements('<element name="x"><button>Hi</button></element>')[0]?.html).toBe(
      '<button>Hi</button>',
    )
  })

  it('does not confuse screen and element tags', () => {
    expect(parseElements('<screen name="a"><main/></screen>')).toEqual([])
  })
})

describe('parseLooseHtml', () => {
  it('rescues markup when the model ignored the tags', () => {
    const r = parseLooseHtml(
      'Here is the page:\n```html\n<main class="p-8"><h1>Hi</h1></main>\n```',
    )
    expect(r?.html).toBe('<main class="p-8"><h1>Hi</h1></main>')
  })

  it('takes the body of a full document', () => {
    const r = parseLooseHtml('<html><head></head><body><main>x</main></body></html>')
    expect(r?.html).toBe('<main>x</main>')
  })

  it('returns null for prose', () => {
    expect(parseLooseHtml('I cannot do that.')).toBeNull()
  })
})

describe('parseJson', () => {
  it('parses fenced json', () => {
    expect(parseJson<{ a: number }>('here:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 })
  })

  it('handles braces inside strings and text after the object', () => {
    expect(parseJson<{ s: string }>('{"s": "a } b {"} and then {"other": 2}')).toEqual({
      s: 'a } b {',
    })
  })

  it('skips a broken candidate and finds the next one', () => {
    expect(parseJson<{ ok: boolean }>('I think {maybe} this: {"ok": true}')).toEqual({ ok: true })
  })

  it('repairs trailing commas', () => {
    expect(parseJson<{ a: number[] }>('{"a": [1, 2,],}')).toEqual({ a: [1, 2] })
  })

  it('throws when there is no json', () => {
    expect(() => parseJson('no json here')).toThrow(/No JSON/)
  })
})

describe('helpers', () => {
  it('readAttr handles bare values', () => {
    expect(readAttr(' name=Bold rationale="x"', 'name')).toBe('Bold')
  })

  it('sanitizeModelHtml keeps normal markup intact', () => {
    const html =
      '<main class="bg-background"><img src="https://picsum.photos/seed/a/10/10" alt=""></main>'
    expect(sanitizeModelHtml(html)).toBe(html)
  })
})
