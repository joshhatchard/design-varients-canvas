import { describe, expect, it } from 'vitest'
import { maskDataUrls } from './data-urls'

const url = `data:image/png;base64,${'A'.repeat(400)}==`

describe('maskDataUrls', () => {
  it('swaps embedded images for placeholders and restores them', () => {
    const html = `<img src="${url}"><img src="${url}">`
    const masked = maskDataUrls({ system: 's', prompt: html })
    expect(masked.prompt).not.toContain('AAAA')
    expect(masked.prompt.length).toBeLessThan(100)
    expect(masked.restore(masked.prompt)).toBe(html)
  })

  it('leaves unknown placeholders and small images alone', () => {
    const small = 'data:image/png;base64,AAAA'
    const masked = maskDataUrls({ system: small, prompt: '' })
    expect(masked.system).toBe(small)
    expect(masked.restore('data:image/png;base64,dvimg7dv')).toBe('data:image/png;base64,dvimg7dv')
  })
})
