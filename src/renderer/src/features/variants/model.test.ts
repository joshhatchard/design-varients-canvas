import { describe, expect, it } from 'vitest'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import { createDesignSystem } from '@shared/design-system/defaults'
import {
  PROJECT_SCHEMA_VERSION,
  type Project,
  type Screen,
  type Variant,
  type VariantGroup,
} from '@shared/types'
import {
  activeGroupFor,
  buildHistory,
  cycleSlot,
  defaultSlot,
  elementName,
  findSectionId,
  tagOf,
  timeAgo,
  variantLetter,
} from './model'

const v = (id: string, over: Partial<Variant> = {}): Variant => ({
  id: `var_${id}`,
  screenId: 'scr_1',
  label: id,
  html: '<main></main>',
  source: { kind: 'generate', prompt: '' },
  status: 'ready',
  createdAt: '2026-12-25T10:00:00.000Z',
  ...over,
})
const g = (id: string, ids: string[], over: Partial<VariantGroup> = {}): VariantGroup => ({
  id: `grp_${id}`,
  screenId: 'scr_1',
  scope: { kind: 'screen' },
  prompt: id,
  variantIds: ids.map((x) => `var_${x}` as const),
  status: 'open',
  createdAt: '2026-12-25T10:00:00.000Z',
  ...over,
})
const screen = (id: string, over: Partial<Screen> = {}): Screen => ({
  id: `scr_${id}`,
  name: id,
  device: 'desktop',
  frame: { x: 0, y: 0, width: 1440, height: 1024 },
  variants: [],
  variantGroups: [],
  createdAt: '',
  updatedAt: '',
  ...over,
})
const project = (screens: Screen[]): Project => ({
  schemaVersion: PROJECT_SCHEMA_VERSION,
  id: 'prj_1',
  name: 'P',
  onboarded: true,
  designSystem: createDesignSystem(),
  screens,
  chat: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  createdAt: '',
  updatedAt: '',
})

describe('letters and flip slots', () => {
  it('labels options A, B, C…', () => {
    expect([0, 1, 2, 7].map(variantLetter)).toEqual(['A', 'B', 'C', 'H'])
    expect(variantLetter(8)).toBe('9')
  })

  it('cycles through original + options and wraps', () => {
    expect(cycleSlot(0, 3, 1)).toBe(1)
    expect(cycleSlot(3, 3, 1)).toBe(0)
    expect(cycleSlot(0, 3, -1)).toBe(3)
  })

  it('shows the first ready option in place for element groups, the original for page groups', () => {
    const s = screen('1', {
      currentVariantId: 'var_base',
      variants: [v('base'), v('a', { status: 'error' }), v('b')],
    })
    expect(
      defaultSlot(s, g('x', ['a', 'b'], { scope: { kind: 'element', elementId: 'el_abcd' } })),
    ).toBe(2)
    expect(defaultSlot(s, g('y', ['a', 'b']))).toBe(0)
    // a brand-new screen has no original to show
    expect(defaultSlot({ ...s, currentVariantId: undefined }, g('y', ['a', 'b']))).toBe(2)
  })
})

describe('activeGroupFor', () => {
  it('prefers the selected screen, else the newest open group', () => {
    const a = screen('a', { variantGroups: [g('old', [], { createdAt: '2026-12-25T09:00:00Z' })] })
    const b = screen('b', { variantGroups: [g('new', [], { createdAt: '2026-12-25T11:00:00Z' })] })
    const c = screen('c', { variantGroups: [g('done', [], { status: 'resolved' })] })
    const p = project([a, b, c])
    expect(activeGroupFor(p, [])?.group.id).toBe('grp_new')
    expect(activeGroupFor(p, ['scr_a'])?.group.id).toBe('grp_old')
    expect(activeGroupFor(p, ['scr_c'])?.group.id).toBe('grp_new')
    expect(activeGroupFor(project([c]), [])).toBeNull()
    expect(activeGroupFor(null, [])).toBeNull()
  })
})

describe('buildHistory', () => {
  it('lists groups and standalone versions newest first', () => {
    const s = screen('1', {
      variants: [
        v('a', { createdAt: '2026-12-25T10:00:00Z' }),
        v('b', { createdAt: '2026-12-25T10:00:00Z' }),
        v('edit', { createdAt: '2026-12-25T12:00:00Z', source: { kind: 'manual' } }),
        v('failed', { createdAt: '2026-12-25T13:00:00Z', status: 'error' }),
      ],
      variantGroups: [g('first', ['a', 'b'], { createdAt: '2026-12-25T10:00:00Z' })],
    })
    const h = buildHistory(s)
    expect(h.map((e) => (e.kind === 'group' ? e.group.id : e.variant.id))).toEqual([
      'var_edit',
      'grp_first',
    ])
    const first = h[1]!
    expect(first.kind === 'group' && first.variants.map((x) => x.id)).toEqual(['var_a', 'var_b'])
  })
})

describe('findSectionId', () => {
  const html = normalizeScreenHtml(
    `<main><header><nav><a>Home</a></nav></header><div class="hero"><h1>Hi</h1><p><b>bold</b></p></div><section><div><button>Go</button></div></section></main>`,
  )
  const id = (sel: string) =>
    new DOMParser()
      .parseFromString(`<body>${html}</body>`, 'text/html')
      .querySelector(sel)!
      .getAttribute('data-dv-id') as `el_${string}`

  it('climbs to the nearest section-like ancestor', () => {
    expect(findSectionId(html, id('button'))).toBe(id('section'))
    expect(findSectionId(html, id('a'))).toBe(id('nav'))
    expect(tagOf(html, findSectionId(html, id('button'))!)).toBe('section')
  })

  it('falls back to the top-level block under the screen root', () => {
    expect(findSectionId(html, id('b'))).toBe(id('div.hero'))
  })

  it('returns the element when it is already a section, and null when missing', () => {
    expect(findSectionId(html, id('section'))).toBe(id('section'))
    expect(findSectionId(html, 'el_nothere')).toBeNull()
  })
})

describe('timeAgo', () => {
  const now = Date.parse('2026-12-25T12:00:00Z')
  it('reads naturally', () => {
    expect(timeAgo('2026-12-25T11:59:50Z', now)).toBe('just now')
    expect(timeAgo('2026-12-25T11:55:00Z', now)).toBe('5 min ago')
    expect(timeAgo('2026-12-25T09:00:00Z', now)).toBe('3 h ago')
  })
})

describe('elementName', () => {
  it('names elements for option labels', () => {
    const html = normalizeScreenHtml(
      `<main><header>h</header><section><h1>Big</h1><button>Go</button></section><section><h2>Pricing plans</h2></section></main>`,
    )
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
    const id = (sel: string) => doc.querySelector(sel)!.getAttribute('data-dv-id') as `el_${string}`
    expect(elementName(html, id('header'))).toBe('Header')
    expect(elementName(html, id('section'))).toBe('Hero')
    expect(elementName(html, id('button'))).toBe('Button')
    expect(elementName(html, id('section:last-child'))).toBe('Pricing plans')
    expect(elementName(html, 'el_nothere')).toBe('Element')
  })
})
