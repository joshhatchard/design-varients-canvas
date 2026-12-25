import { describe, expect, it } from 'vitest'
import { buildElementTree, elementKind, pathTo } from './element-tree'

const html = `
<main data-dv-id="el_main01">
  <header data-dv-id="el_head01">
    <nav data-dv-id="el_nav001"><a data-dv-id="el_link01" href="#">Pricing</a></nav>
  </header>
  <div class="wrapper">
    <h1 data-dv-id="el_h10001">Design   faster with variants and a very long headline</h1>
    <img data-dv-id="el_img001" alt="Hero shot" />
    <button data-dv-id="el_btn001">Get started</button>
    <svg data-dv-id="el_svg001"><path data-dv-id="el_path01" /></svg>
  </div>
  <script>alert(1)</script>
</main>`

describe('buildElementTree', () => {
  const tree = buildElementTree(html)

  it('builds the tree from data-dv-id nodes and lifts children of unnamed wrappers', () => {
    expect(tree).toHaveLength(1)
    const main = tree[0]!
    expect(main.label).toBe('Main')
    expect(main.children.map((c) => c.id)).toEqual([
      'el_head01',
      'el_h10001',
      'el_img001',
      'el_btn001',
      'el_svg001',
    ])
  })

  it('labels leaves with their text or alt, and truncates', () => {
    const main = tree[0]!
    const byId = Object.fromEntries(main.children.map((c) => [c.id, c]))
    expect(byId.el_btn001!.label).toBe('Get started')
    expect(byId.el_img001!.label).toBe('Image · Hero shot')
    expect(byId.el_h10001!.label).toMatch(/^Design faster with variants.*…$/)
    expect(byId.el_h10001!.label.length).toBeLessThanOrEqual(32)
    expect(byId.el_svg001!.children).toEqual([])
    expect(main.children[0]!.label).toBe('Header')
    expect(main.children[0]!.children[0]!.children[0]!.label).toBe('Pricing')
  })

  it('finds the path to a nested element', () => {
    expect(pathTo(tree, 'el_link01' as never)).toEqual([
      'el_main01',
      'el_head01',
      'el_nav001',
      'el_link01',
    ])
    expect(pathTo(tree, 'el_nope00' as never)).toEqual([])
  })

  it('handles empty html and kinds', () => {
    expect(buildElementTree('  ')).toEqual([])
    expect(elementKind('p')).toBe('text')
    expect(elementKind('button')).toBe('button')
    expect(elementKind('section')).toBe('container')
  })
})
