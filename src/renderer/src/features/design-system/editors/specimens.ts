import { typeScale } from '@shared/design-system/css'
import type { DesignTokens } from '@shared/types'

/** Type specimen screen for the typography editor. */
export function specimenHtml(tokens: DesignTokens): string {
  const steps = Object.entries(typeScale(tokens.typography.baseSize, tokens.typography.scaleRatio))
    .reverse()
    .map(
      ([step, size]) =>
        `<div class="flex items-baseline gap-6 border-b border-border py-2"><span class="w-24 shrink-0 font-mono text-xs text-muted-foreground">text-${step} · ${parseFloat(size).toFixed(0)}px</span><span class="text-${step} ${['xs', 'sm', 'base', 'lg'].includes(step) ? 'font-sans' : 'font-display font-bold tracking-[var(--tracking-heading)]'} truncate">${['xs', 'sm', 'base', 'lg'].includes(step) ? 'Body copy reads calmly at this size' : 'Design at the speed of thought'}</span></div>`,
    )
    .join('')
  return `<main class="min-h-screen bg-background p-8 text-foreground">${steps}<p class="mt-6 max-w-2xl font-sans text-base text-muted-foreground">Paragraphs use the body font with a line height of ${tokens.typography.lineHeight}. Good body text sits around 60 to 75 characters per line. <code class="font-mono text-sm text-foreground">font-mono</code> is for code and numbers.</p></main>`
}
