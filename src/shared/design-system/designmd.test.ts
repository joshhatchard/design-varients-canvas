import { describe, expect, it } from 'vitest'
import { createDesignSystem } from './defaults'
import { exportDesignMd, importDesignMd } from './designmd'
import { getPreset } from './presets'

describe('DESIGN.md', () => {
  it('round-trips through the token block', () => {
    const ds = createDesignSystem('Ledger')
    ds.tokens = getPreset('editorial')!.tokens
    ds.brief.productName = 'Ledger'
    ds.guidelines = [{ id: 'g1', text: 'Buttons are always pill shaped' }]
    const md = exportDesignMd(ds)
    expect(md).toContain('# Ledger')
    expect(md).toContain('## Colors')
    expect(md).toContain('Playfair Display')
    expect(md).toContain('`ds-btn`')
    const back = importDesignMd(md)
    expect(back.source).toBe('tokens')
    expect(back.tokens).toEqual(ds.tokens)
    expect(back.name).toBe('Ledger')
    expect(back.guidelines).toEqual(['Buttons are always pill shaped'])
  })

  it('reads a hand-written DESIGN.md', () => {
    const md = `# Acme

## Colors
- **Primary:** #E11D48
- Background: #0B0B0F
- Text: #F4F4F5
| on-primary | #ffffff | text on buttons |

## Typography
- Headings: Fraunces
- Body: DM Sans (400, 500)
- Base size 17px

## Shape
- sm 4px, md 8px, lg 12px
`
    const r = importDesignMd(md)
    expect(r.source).toBe('markdown')
    expect(r.tokens.colors.primary).toBe('#e11d48')
    expect(r.tokens.colors.background).toBe('#0b0b0f')
    expect(r.tokens.colors.foreground).toBe('#f4f4f5')
    expect(r.tokens.colors['primary-foreground']).toBe('#ffffff')
    expect(r.tokens.typography.fonts.display.family).toBe('Fraunces')
    expect(r.tokens.typography.fonts.sans.family).toBe('DM Sans')
    expect(r.tokens.typography.baseSize).toBe(17)
    expect(r.tokens.radius.md).toBe('8px')
  })
})
