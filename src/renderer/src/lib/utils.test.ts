import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('keeps a text colour next to our custom text sizes', () => {
    expect(cn('text-ui-md text-primary-ink', 'text-ui-lg')).toBe('text-primary-ink text-ui-lg')
    expect(cn('text-ink-2', 'text-brand')).toBe('text-brand')
  })
})
