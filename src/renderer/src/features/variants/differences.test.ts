import { describe, expect, it } from 'vitest'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import { describeDifferences, streamStage } from './differences'

const ready = (html: string) => ({ html: normalizeScreenHtml(html), status: 'ready' as const })

describe('describeDifferences (pages)', () => {
  const A = ready(
    `<main><header>n</header><section class="grid grid-cols-2"><h1 class="text-6xl">Hi</h1><img src="x"></section><section>b</section></main>`,
  )
  const B = ready(
    `<main><header>n</header><section class="text-center"><h1 class="text-6xl">Hi</h1></section><section>b</section></main>`,
  )
  const C = ready(
    `<main><header>n</header><section class="bg-primary text-center"><h1 class="text-6xl">Hi</h1></section><section>b</section><section><table></table></section></main>`,
  )

  it('names only the traits that differ between siblings', () => {
    const [a, b, c] = describeDifferences([A, B, C])
    expect(a).toBe('split layout · imagery')
    // B has nothing of its own, so it lists every trait that varies
    expect(b).toBe('3 sections · centred · no imagery')
    expect(c).toBe('4 sections · dark hero · table')
    // the shared big headline is never mentioned
    expect([a, b, c].join(' ')).not.toContain('big type')
  })

  it('caps the number of traits', () => {
    expect(describeDifferences([A, B, C], null, 1)[2]).toBe('4 sections')
  })

  it('says nothing until two options are ready', () => {
    expect(describeDifferences([A, { html: '', status: 'pending' }])).toEqual(['', ''])
  })
})

describe('describeDifferences (elements)', () => {
  it('compares just the element', () => {
    const page = (btn: string) =>
      ready(
        `<main><section><h1>Hi</h1>${btn}</section></main>`.replace(
          '<section>',
          '<section data-dv-id="el_target1">',
        ),
      )
    const [a, b] = describeDifferences(
      [
        page('<button class="rounded-full bg-primary px-6">Go</button>'),
        page(
          '<button class="rounded-md border px-6">Go</button><button class="rounded-md">More</button>',
        ),
      ],
      'el_target1',
    )
    expect(a).toBe('pill shapes · 1 button')
    expect(b).toBe('rounded · 2 buttons · outlined')
  })
})

describe('streamStage', () => {
  it('tracks how far an option has got', () => {
    expect(streamStage({ status: 'pending', html: '' })).toEqual({
      label: 'Planning directions',
      percent: 0,
    })
    expect(streamStage({ status: 'pending', html: '', planned: true })).toEqual({
      label: 'Waiting for the first code',
      percent: 0,
    })
    expect(streamStage({ status: 'streaming', html: 'x'.repeat(800) })).toEqual({
      label: 'Laying out',
      percent: 10,
    })
    expect(streamStage({ status: 'streaming', html: 'x'.repeat(20000) })!.percent).toBe(95)
    expect(streamStage({ status: 'ready', html: '' })).toBeNull()
  })
})
