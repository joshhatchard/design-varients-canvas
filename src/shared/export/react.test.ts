import { describe, expect, it } from 'vitest'
import { componentName, htmlToJsx } from './react'

describe('react export', () => {
  it('converts html to jsx', () => {
    const jsx = htmlToJsx(
      '<div class="p-4" data-dv-id="el_aaaaaa"><img src="https://x.test/a.png"><label for="x" style="margin-top: 4px">Hi</label></div>',
    )
    expect(jsx).toBe(
      '<div className="p-4"><img src="https://x.test/a.png" /><label htmlFor="x" style={{ "marginTop": "4px" }}>Hi</label></div>',
    )
  })
  it('makes component names', () => {
    expect(componentName('pricing page')).toBe('PricingPage')
    expect(componentName('404')).toBe('Screen404')
  })
})

describe('react export: attributes', () => {
  it('maps form fields to uncontrolled props and drops booleans that would be false', () => {
    expect(
      htmlToJsx(
        '<input value="a" checked required=""><select><option selected>One</option></select><button value="x" disabled="">B</button><textarea readonly></textarea>',
      ),
    ).toBe(
      '<input defaultValue="a" defaultChecked required /><select><option>One</option></select><button value="x" disabled>B</button><textarea readOnly></textarea>',
    )
  })
  it('escapes braces in text and removes comments', () => {
    expect(htmlToJsx('<p>a {b} c<!-- note --></p>')).toBe("<p>a {'{'}b{'}'} c</p>")
  })
  it('maps svg attributes', () => {
    expect(
      htmlToJsx('<svg viewbox="0 0 1 1"><path stroke-width="2" fill-rule="evenodd"></path></svg>'),
    ).toContain('viewBox="0 0 1 1"')
  })
})
