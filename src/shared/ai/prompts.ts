import type { DesignSystem, TokenSection } from '../types/design-system'
import type { PageBrief, Screen } from '../types/screen'
import type { Project } from '../types/project'
import { DEVICE_SIZES } from '../types/screen'

/**
 * Prompt builders. Every builder returns { system, prompt } for an AIRunner.
 * Keep the output contracts in sync with parse.ts.
 */

export interface Prompt {
  system: string
  prompt: string
}

const MARKUP_RULES = `Markup rules:
- Output HTML only (no <html>, <head>, <body>, no <script>). One root element per screen.
- Style ONLY with Tailwind v4 utility classes. Use the design system's semantic tokens:
  colours bg-background text-foreground bg-surface bg-primary text-primary-foreground bg-secondary bg-muted text-muted-foreground bg-accent border-border ring-ring text-destructive;
  fonts font-sans font-display font-mono; radii rounded-sm rounded-md rounded-lg rounded-xl rounded-full; shadows shadow-sm shadow-md shadow-lg; headings use tracking-[var(--tracking-heading)].
- Never hard-code hex colours or font families; that breaks design-system changes.
- Images: use https://picsum.photos/seed/<word>/<w>/<h> or inline SVG. Icons: inline SVG (lucide style, stroke=currentColor).
- Realistic, specific copy for this product. No lorem ipsum.
- Preserve every existing data-dv-id attribute you keep. New elements need no id.`

export function describeDesignSystem(ds: DesignSystem): string {
  const b = ds.brief
  const t = ds.tokens
  return [
    `Product: ${b.productName || 'unnamed'} — ${b.productDescription}`,
    b.audience && `Audience: ${b.audience}`,
    b.personality.length && `Personality: ${b.personality.join(', ')}`,
    b.references.length && `References: ${b.references.join(', ')}`,
    b.avoid.length && `Avoid: ${b.avoid.join(', ')}`,
    `Fonts: sans ${t.typography.fonts.sans.family}, display ${t.typography.fonts.display.family}`,
    `Density: ${t.spacing.density}. Radius md ${t.radius.md}.`,
    `Colours: ${Object.entries(t.colors)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}`,
    ds.guidelines.length && `Guidelines:\n${ds.guidelines.map((g) => `- ${g.text}`).join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n')
}

function systemPrompt(project: Project): string {
  return `You are a world-class product designer who designs directly in HTML + Tailwind.
You design beautiful, production-quality screens that follow the design system exactly.

Design system:
${describeDesignSystem(project.designSystem)}

${MARKUP_RULES}`
}

export function briefText(brief?: PageBrief): string {
  if (!brief) return ''
  return [
    `Purpose: ${brief.purpose}`,
    brief.sections.length && `Sections: ${brief.sections.join(', ')}`,
    ...Object.entries(brief.content).map(([k, v]) => `${k}: ${v}`),
    brief.notes && `Notes: ${brief.notes}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** Distinct creative directions so parallel variants differ meaningfully. */
export const VARIANT_DIRECTIONS = [
  'the most conventional, polished take a top SaaS company would ship',
  'a bolder, more editorial take with stronger typography and contrast',
  'a minimal, airy take with generous whitespace and restraint',
  'a dense, information-rich take for power users',
  'an unexpected, playful layout that still respects the system',
  'a visually rich take with imagery and depth',
  'a take optimised for conversion with clear hierarchy and CTAs',
  'an asymmetric, magazine-style composition',
]

export function screenVariantPrompt(args: {
  project: Project
  screen: Screen
  request: string
  direction: string
  otherScreens?: string[]
}): Prompt {
  const size =
    args.screen.device === 'custom' ? args.screen.frame : DEVICE_SIZES[args.screen.device]
  return {
    system: systemPrompt(args.project),
    prompt: `Design the screen "${args.screen.name}" for a ${size.width}px-wide viewport.
${briefText(args.screen.brief)}
Request: ${args.request}
Direction for this variant: ${args.direction}.
${args.otherScreens?.length ? `Other screens in this product (keep nav/footer consistent): ${args.otherScreens.join(', ')}` : ''}

Respond with exactly one block:
<screen name="2-4 word name for this variant" rationale="one sentence on the idea">
...html...
</screen>`,
  }
}

export function editScreenPrompt(args: {
  project: Project
  html: string
  request: string
}): Prompt {
  return {
    system: systemPrompt(args.project),
    prompt: `Here is the current screen:
${args.html}

Apply this change: ${args.request}
Keep everything else the same. Respond with one <screen name="..." rationale="..."> block containing the full updated screen.`,
  }
}

export function elementVariantPrompt(args: {
  project: Project
  screenHtml: string
  elementHtml: string
  request: string
  direction: string
}): Prompt {
  return {
    system: systemPrompt(args.project),
    prompt: `Full screen for context:
${args.screenHtml}

Redesign only this element:
${args.elementHtml}

Request: ${args.request || 'Give a fresh alternative.'}
Direction: ${args.direction}.
It must fit in the same place in the layout. Respond with exactly one block:
<element name="2-4 word name" rationale="one sentence">...one root element...</element>`,
  }
}

export function designSystemPrompt(args: {
  project: Project
  request: string
  section?: TokenSection
  direction: string
}): Prompt {
  const current = JSON.stringify(args.project.designSystem.tokens, null, 2)
  return {
    system: `You are a senior brand and design-systems designer. You produce cohesive, accessible design tokens (WCAG AA contrast for foreground/background pairs).`,
    prompt: `Product brief:
${describeDesignSystem(args.project.designSystem)}

Current tokens:
${current}

Request: ${args.request || 'Propose a design system for this product.'}
${args.section ? `Only change the "${args.section}" section; copy every other section unchanged.` : 'You may change every section.'}
Direction: ${args.direction}.

Respond with a fenced json block: {"label": "2-4 words", "rationale": "one sentence", "tokens": <full tokens object, same shape as current>}`,
  }
}

export function interviewPrompt(args: {
  kind: 'design-system' | 'page'
  depth: 'quick' | 'standard' | 'deep'
  context: string
  transcript: { question: string; answer: string }[]
}): Prompt {
  const target = { quick: 3, standard: 6, deep: 10 }[args.depth]
  return {
    system: `You are a thoughtful product designer interviewing a client before designing. Ask sharp, specific questions, one or two at a time, offering concrete options and a suggested default so answering is fast.`,
    prompt: `We are about to design ${args.kind === 'design-system' ? 'the design system (brand, colour, type, feel)' : 'a new page'}.
Context: ${args.context}
Aim for about ${target} questions in total. Asked so far:
${args.transcript.map((t, i) => `${i + 1}. Q: ${t.question}\n   A: ${t.answer}`).join('\n') || '(none)'}

If you have enough, respond with json {"done": true, "summary": "...", "brief": {...}}.
Otherwise respond with json {"done": false, "questions": [{"id": "...", "question": "...", "kind": "text|single|multi|color|font", "options": [...], "suggestion": "..."}]}.
For a design-system brief use keys productName, productDescription, audience, personality[], references[], avoid[]. For a page brief use purpose, sections[], content{}, notes.`,
  }
}

export function intentPrompt(args: {
  project: Project
  message: string
  selection: string
}): Prompt {
  return {
    system: `You route requests in a design tool. Screens: ${args.project.screens.map((s) => `"${s.name}" (${s.id})`).join(', ') || 'none'}.`,
    prompt: `Selection: ${args.selection || 'nothing'}
User: ${args.message}

Classify as json, one of:
{"kind":"add-screen","name":"...","request":"..."}
{"kind":"screen-variants","screenId":"...","request":"..."}
{"kind":"edit-screen","screenId":"...","request":"..."}
{"kind":"element-variants","request":"..."}
{"kind":"design-system","section":"colors|typography|radius|spacing|shadows|null","request":"..."}
{"kind":"reply","text":"..."}`,
  }
}
