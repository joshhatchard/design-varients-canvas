import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Markdown } from './markdown'
import { parseBlocks } from './markdown-blocks'

afterEach(cleanup)

describe('markdown', () => {
  it('splits paragraphs and lists', () => {
    expect(parseBlocks('Hi\nthere\n\n- a\n- b\n1. c')).toEqual([
      { kind: 'p', lines: ['Hi', 'there'] },
      { kind: 'ul', items: ['a', 'b'] },
      { kind: 'ol', items: ['c'] },
    ])
  })

  it('renders inline styles without injecting HTML', () => {
    const { container } = render(
      <Markdown text={'**Bold** and `code` <img src=x onerror=alert(1)>'} />,
    )
    expect(container.querySelector('strong')?.textContent).toBe('Bold')
    expect(container.querySelector('code')?.textContent).toBe('code')
    expect(container.querySelector('img')).toBeNull()
  })
})
