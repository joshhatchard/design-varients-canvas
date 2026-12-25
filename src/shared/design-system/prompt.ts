import type { DesignSystem, DesignTokens, TokenSection } from '../types/design-system'
import { COMPONENT_CLASSES, COMPONENT_KEYS } from './components'
import { mergeSection } from './css'
import { normalizeTokens, SECTION_LABELS } from './normalize'

/**
 * Prompt contract for changing the design system directly by prompt (no
 * variants): "make it warmer", "rounder buttons", "use a serif for headings".
 * Variants of the system go through the AI engine (shared/ai/engine.ts); this
 * is the single-shot edit. Returns { system, prompt } for an AIRunner.
 */

export interface DesignSystemChange {
  tokens: DesignTokens
  summary: string
}

/** One-line list of the component classes, for any prompt that writes screens. */
export function componentClassesForPrompt(tokens: DesignTokens): string {
  if (!tokens.components) return ''
  return `Component classes (prefer these over re-styling by hand): ${COMPONENT_KEYS.map(
    (k) => `${COMPONENT_CLASSES[k]}`,
  ).join(', ')}. Add layout utilities next to them as needed.`
}

export function designSystemChangePrompt(args: {
  ds: DesignSystem
  request: string
  section?: TokenSection
}): { system: string; prompt: string } {
  const { ds, request, section } = args
  const b = ds.brief
  const scope = section
    ? `Change ONLY the "${section}" section (${SECTION_LABELS[section]}). Copy every other section unchanged.`
    : 'Change whatever the request needs; keep everything else as it is.'
  return {
    system:
      'You are a senior brand and design-systems designer. You edit design tokens precisely, keep them cohesive, and keep foreground/background pairs at WCAG AA contrast (4.5:1 for text).',
    prompt: `Product: ${b.productName || 'unnamed'}${b.productDescription ? ` (${b.productDescription})` : ''}
${b.personality.length ? `Personality: ${b.personality.join(', ')}\n` : ''}${ds.guidelines.length ? `Guidelines:\n${ds.guidelines.map((g) => `- ${g.text}`).join('\n')}\n` : ''}
Current tokens:
\`\`\`json
${JSON.stringify(ds.tokens, null, 2)}
\`\`\`

Request: ${request}
${scope}

Rules:
- Colours are hex. Every "x" colour with an "x-foreground" pair must stay readable on it.
- Fonts must be Google Fonts families (set "googleFont" to the same name).
- Component recipes are Tailwind v4 class lists using only token utilities (bg-primary, text-muted-foreground, rounded-md, shadow-sm, px-4 ...). No hex, no arbitrary values.

Respond with a fenced json block: {"summary": "one sentence describing what changed", "tokens": <the full tokens object, same shape as current>}`,
  }
}

/** Extracts and sanitises the model's answer. Throws if there is no usable JSON. */
export function parseDesignSystemChange(
  text: string,
  current: DesignTokens,
  section?: TokenSection,
): DesignSystemChange {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)```/.exec(text)?.[1]
  const raw = fenced ?? text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    throw new Error('The AI answer had no readable tokens')
  }
  const obj = json as { tokens?: unknown; summary?: unknown }
  const tokensIn = obj && typeof obj === 'object' && 'tokens' in obj ? obj.tokens : json
  if (!tokensIn || typeof tokensIn !== 'object') throw new Error('The AI answer had no tokens')
  const next = normalizeTokens(tokensIn, current)
  return {
    tokens: section ? mergeSection(current, next, section) : next,
    summary:
      typeof obj.summary === 'string' ? obj.summary.slice(0, 300) : 'Updated the design system.',
  }
}
