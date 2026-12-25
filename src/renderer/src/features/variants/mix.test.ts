import { describe, expect, it } from 'vitest'
import { listElementIds, normalizeScreenHtml } from '@shared/html/element-ids'
import { listSections, mixSections } from './mix'

const A = normalizeScreenHtml(
  `<main class="bg-background"><div class="mx-auto max-w-6xl"><header>Nav A</header><section><h1>Hero A</h1></section><section><h2>Pricing A</h2></section><footer>F</footer></div></main>`,
)
const B = normalizeScreenHtml(
  `<main class="bg-surface"><header>Nav B</header><section class="grid grid-cols-2"><h1>Hero B</h1></section><section><h2>Plans and pricing</h2><table></table></section></main>`,
)

describe('listSections', () => {
  it('lists top-level sections with short names, through wrapper divs', () => {
    expect(listSections(A).map((s) => s.name)).toEqual(['Header', 'Hero', 'Pricing A', 'Footer'])
    expect(listSections(B).map((s) => s.name)).toEqual(['Header', 'Hero', 'Plans and pricing'])
    expect(listSections('')).toEqual([])
  })
})

describe('mixSections', () => {
  it("keeps the base page's root and wrappers and swaps in the picked sections", () => {
    const a = listSections(A)
    const b = listSections(B)
    const html = mixSections(A, [a[0]!.html, a[1]!.html, b[2]!.html, a[3]!.html])
    expect(html).toContain('bg-background')
    expect(html).toContain('max-w-6xl')
    expect(html).toContain('Hero A')
    expect(html).toContain('Plans and pricing')
    expect(html).not.toContain('Pricing A')
    expect(listSections(html).map((s) => s.name)).toEqual([
      'Header',
      'Hero',
      'Plans and pricing',
      'Footer',
    ])
  })

  it('renumbers ids when the same section is used twice', () => {
    const hero = listSections(A)[1]!.html
    const html = mixSections(A, [hero, hero])
    const ids = listElementIds(html)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
