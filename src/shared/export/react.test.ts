import { describe, expect, it } from 'vitest'
import { componentName, htmlToJsx } from './react'

describe('react export', () => {
  it('converts html to jsx', () => {
    const jsx = htmlToJsx(
      '<div class="p-4" data-dv-id="el_aaaaaa"><img src="a.png"><label for="x" style="margin-top: 4px">Hi</label></div>',
    )
    expect(jsx).toBe(
      '<div className="p-4"><img src="a.png" /><label htmlFor="x" style={{ "marginTop": "4px" }}>Hi</label></div>',
    )
  })
  it('makes component names', () => {
    expect(componentName('pricing page')).toBe('PricingPage')
    expect(componentName('404')).toBe('Screen404')
  })
})
