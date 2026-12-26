import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('keeps a text colour next to our custom text sizes', () => {
    expect(cn('text-ui-md text-primary-ink', 'text-ui-lg')).toBe('text-primary-ink text-ui-lg')
    expect(cn('text-ink-2', 'text-brand')).toBe('text-brand')
  })
})

describe('cn with control sizes', () => {
  it('lets a caller height replace the shared control height', () => {
    expect(cn('h-control px-4', 'h-7')).toBe('px-4 h-7')
    expect(cn('size-control-sm', 'size-6')).toBe('size-6')
    expect(cn('h-row', 'h-9')).toBe('h-9')
  })
})
