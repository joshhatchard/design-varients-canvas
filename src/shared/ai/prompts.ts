import type { DesignSystem, TokenSection } from '../types/design-system'
import type { PageBrief, Screen } from '../types/screen'
import type { ChatMessage } from '../types/chat'
import type { Project } from '../types/project'
import type { ScreenId } from '../types/ids'
import { DEVICE_SIZES, isMicroflow } from '../types/screen'
import { tokenRulesText } from './tokens'
import { componentClassesForPrompt } from '../design-system/prompt'
import { MICROFLOW_VOCABULARY } from '../microflows/vocabulary'
import { PROTOTYPE_FORMAT, PROTOTYPE_GUIDE } from '../microflows/prototype'

/**
 * Prompt builders. Every builder returns { system, prompt } for an AIRunner.
 * Keep the output contracts in sync with parse.ts / edits.ts and the mock
 * provider (providers/mock.ts recognises each contract by its marker text).
 *
 * The system prompt depends only on the project's design system, so it is
 * identical across the N parallel runs of one request and across requests
 * until the system changes. That keeps API prompt caching effective.
 */

export interface Prompt {
  system: string
  prompt: string
}

const MARKUP_RULES = `Markup rules:
- Output HTML only (no <html>, <head>, <body>, no <script>, no <style>). One root element per screen, filling the full viewport width.
- Style ONLY with Tailwind v4 utility classes, following the design-system rules below.
- Use semantic structure: header/nav, main, section, footer, h1-h3 in order, ul/li for lists, form/label/input for forms, button for actions, a for navigation.
- Accessible by default: every img has a specific alt, icon-only buttons have aria-label, inputs have labels, text sits on its paired token (bg-primary + text-primary-foreground), tap targets at least 40px tall.
- Images: use https://picsum.photos/seed/<word>/<w>/<h> or inline SVG. Icons: inline SVG (lucide style, 24x24 viewBox, stroke="currentColor", fill="none", stroke-width="2"), sized with size-4/size-5.
- Realistic, specific copy and data for this product (names, numbers, dates). No lorem ipsum, no "Feature 1", no empty placeholder boxes.
- Craft: one clear focal point per screen, a consistent spacing rhythm, aligned edges, generous section padding, and a readable line length (max-w-prose for long text).
- Preserve every existing data-dv-id attribute you keep. New elements need no id.
- Do not use tools, run commands or read files. Answer directly in the requested format.`

/** Extra guidance that depends on the frame size. */
export function deviceNote(width: number): string {
  if (width <= 480)
    return 'This is a phone screen: single column, px-4 side padding, sticky top bar or bottom tab bar where it fits, thumb-friendly controls, no hover-only interactions.'
  if (width <= 900) return 'This is a tablet screen: up to two columns, comfortable touch targets.'
  return 'This is a desktop screen: use the width with a centred max-w container (max-w-6xl or max-w-7xl) and multi-column layouts where they help.'
}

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
    `Colours (for your judgement only; always refer to them by token name): ${Object.entries(
      t.colors,
    )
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

${[
  tokenRulesText(project.designSystem.tokens),
  componentClassesForPrompt(project.designSystem.tokens),
]
  .filter(Boolean)
  .join('\n')}

${MARKUP_RULES}`
}

/** Line telling the model how to use attached reference images. */
export function referenceNote(
  count: number | undefined,
  kind: 'design' | 'system' = 'design',
): string {
  if (!count) return ''
  const n = count === 1 ? 'a reference image' : `${count} reference images`
  return kind === 'system'
    ? `The user attached ${n}. Take the palette, type feel, shape and depth from ${count === 1 ? 'it' : 'them'}, then make the tokens accessible.`
    : `The user attached ${n}. Use ${count === 1 ? 'it' : 'them'} as the reference for layout, hierarchy, density and mood. Keep to the design-system tokens: translate their colours and fonts to the closest tokens instead of copying them.`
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

/** Fallback creative directions, used when the planner step is off or fails. */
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

/** One entry of the planner's output: a concrete, distinct brief for one variant. */
export interface VariantPlan {
  name: string
  /** The core idea in one sentence. */
  idea: string
  /** Concrete structure: what goes where, in order. */
  layout: string
  /** What makes this one different from the others. */
  distinct: string
}

export function planText(plan: VariantPlan): string {
  return `${plan.name}: ${plan.idea}\nLayout: ${plan.layout}\nWhat sets it apart: ${plan.distinct}`
}

export type PlanTarget = 'screen' | 'element' | 'design-system' | 'sections'

/**
 * Planner: one small call that writes N genuinely different briefs before the
 * N parallel generations run. Asking one generation for "3 variants" tends to
 * give near-copies; separate briefs force real differences.
 */
export function planVariantsPrompt(args: {
  project: Project
  target: PlanTarget
  /** What is being designed: screen name + size, the element's HTML, or the section. */
  subject: string
  request: string
  count: number
  imageCount?: number
}): Prompt {
  const what = {
    screen: 'whole-screen layouts',
    element: 'alternatives for one element of a screen',
    'design-system': 'design-system directions (palette, type, shape, depth)',
    sections:
      'new sections to add below the existing content of a page (the existing sections stay as they are)',
  }[args.target]
  return {
    system: `You are a design director planning ${what}. You make each option a genuinely different idea (structure, hierarchy, composition, emphasis), not a recolour or a reshuffle of the same parts. Every option must still satisfy the request and stay on the product's design system.

Product context:
${describeDesignSystem(args.project.designSystem)}`,
    prompt: `Subject: ${args.subject}
Request: ${args.request || 'Give fresh alternatives.'}
${referenceNote(args.imageCount, args.target === 'design-system' ? 'system' : 'design')}

Plan ${args.count} distinct directions. Respond with json only:
{"variants": [{"name": "2-4 words", "idea": "one sentence", "layout": "concrete structure, top to bottom", "distinct": "what makes it different from the others"}]}`,
  }
}

/** Pull the first top-level-ish `<tag>...</tag>` (nesting-aware) out of HTML. */
export function extractTag(html: string, tag: string): string | null {
  const open = new RegExp(`<${tag}\\b[^>]*>`, 'i')
  const m = open.exec(html)
  if (!m) return null
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi')
  re.lastIndex = m.index
  let depth = 0
  let t: RegExpExecArray | null
  while ((t = re.exec(html))) {
    depth += t[1] ? -1 : 1
    if (depth === 0) return html.slice(m.index, t.index + t[0].length)
  }
  return null
}

/**
 * Nav and footer from another screen's current version, so a new page reuses
 * them instead of inventing new ones (drift between pages is a common complaint).
 */
export function sharedChrome(project: Project, exclude: ScreenId): string | null {
  for (const s of project.screens) {
    if (s.id === exclude || !s.currentVariantId) continue
    const html = s.variants.find((v) => v.id === s.currentVariantId)?.html
    if (!html) continue
    const parts = [
      extractTag(html, 'header') ?? extractTag(html, 'nav'),
      extractTag(html, 'footer'),
    ]
      .filter(Boolean)
      .join('\n')
    if (parts) return parts
  }
  return null
}

export function currentHtml(screen: Screen): string | null {
  if (!screen.currentVariantId) return null
  return screen.variants.find((v) => v.id === screen.currentVariantId)?.html ?? null
}

/**
 * Microflows: a small frame holding ONE live interaction, built as a working
 * mini prototype (html + a vanilla JS script, see microflows/prototype.ts).
 * Added to prompts for microflow frames; the mock provider recognises
 * "microflow frame". `legacy` adds the declarative vocabulary, for a
 * microflow whose current html still uses it.
 */
export function microflowNote(width: number, height: number, legacy = false): string {
  return [
    `This is a microflow frame (${width}x${height}px): a small, self-contained, interactive prototype of one interaction, not a page. Make the root element fill the frame (min-h-screen, which is pinned to the frame height) and keep everything inside it, with no page navigation or footer. Show the starting state clearly.`,
    PROTOTYPE_GUIDE,
    legacy &&
      `The current version uses the older declarative interaction attributes below. Replace them with the script, or keep them working if you leave the behaviour as it is.\n${MICROFLOW_VOCABULARY}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** The answer format for a microflow: one <screen> block, then the ```js prototype. */
function microflowFormat(name: string, rationale: string): string {
  return `Respond with exactly one block:
<screen name="${name}" rationale="${rationale}">
...html...
</screen>
${PROTOTYPE_FORMAT}`
}

const usesVocabulary = (html: string | null | undefined) => !!html && /data-dv-action=/.test(html)

export function screenVariantPrompt(args: {
  project: Project
  screen: Screen
  request: string
  /** A planner brief, or a fallback direction string. */
  direction: string | VariantPlan
  otherScreens?: string[]
  /** Names of the sibling variants being generated in parallel. */
  siblings?: string[]
  /** Existing nav/footer markup to reuse. */
  chrome?: string | null
  /** The screen's current version, if any. */
  current?: string | null
  imageCount?: number
}): Prompt {
  const size =
    args.screen.device === 'custom' ? args.screen.frame : DEVICE_SIZES[args.screen.device]
  const direction =
    typeof args.direction === 'string'
      ? `Direction for this variant: ${args.direction}.`
      : `Brief for this variant:\n${planText(args.direction)}`
  const flow = isMicroflow(args.screen)
  return {
    system: systemPrompt(args.project),
    prompt: [
      `Design the screen "${args.screen.name}" for a ${size.width}px-wide viewport.`,
      flow
        ? microflowNote(size.width, size.height, usesVocabulary(args.current))
        : deviceNote(size.width),
      briefText(args.screen.brief),
      `Request: ${args.request}`,
      referenceNote(args.imageCount),
      direction,
      args.siblings?.length &&
        `Other variants are being made in parallel (${args.siblings.join(', ')}); make yours clearly different from them.`,
      args.otherScreens?.length &&
        `Other screens in this product: ${args.otherScreens.join(', ')}.`,
      args.chrome &&
        `Reuse this existing navigation/footer exactly (same markup and data-dv-id values) so pages stay consistent:\n${args.chrome}`,
      args.current &&
        `Current version of this screen, for content and context (the layout may change to follow the brief):\n${args.current}`,
      flow
        ? microflowFormat(
            '2-4 word name for this variant',
            'one sentence on how this interaction feels to use',
          )
        : `Respond with exactly one block:
<screen name="2-4 word name for this variant" rationale="one sentence on the idea">
...html...
</screen>`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}

/**
 * Extend a screen: design only the NEW sections the user asked for. The app
 * inserts them into the current page (shared/html/sections.ts), so the
 * existing sections can't change.
 */
export function extendScreenPrompt(args: {
  project: Project
  screen: Screen
  currentHtml: string
  request: string
  direction: string | VariantPlan
  siblings?: string[]
  imageCount?: number
}): Prompt {
  const size =
    args.screen.device === 'custom' ? args.screen.frame : DEVICE_SIZES[args.screen.device]
  const direction =
    typeof args.direction === 'string'
      ? `Direction for this option: ${args.direction}.`
      : `Brief for this option:\n${planText(args.direction)}`
  return {
    system: systemPrompt(args.project),
    prompt: [
      `The screen "${args.screen.name}" (${size.width}px wide) already exists. Here it is:\n${args.currentHtml}`,
      `Add new sections to it. Request: ${args.request}`,
      referenceNote(args.imageCount),
      direction,
      args.siblings?.length &&
        `Other options are being made in parallel (${args.siblings.join(', ')}); make yours clearly different from them.`,
      `Rules:
- Output ONLY the new sections, as one or more top-level elements (usually <section>). Do not repeat, restyle or rewrite anything that is already on the page: no navigation, no hero, no footer. They stay exactly as they are and your sections are inserted after the existing content (before the footer, if there is one).
- Match the existing page's visual language: the same container widths, spacing rhythm, type styles and token classes, so the new sections look like they belong.
- Write real copy that continues the page's story.`,
      `Respond with exactly one block:
<sections name="2-4 word name for this option" rationale="one sentence on the idea">
...the new sections' html...
</sections>`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}

export function editScreenPrompt(args: {
  project: Project
  html: string
  request: string
  imageCount?: number
  /** The screen is a microflow (keep its interaction working). */
  microflow?: { width: number; height: number }
  /** The microflow's current prototype script. */
  script?: string
}): Prompt {
  const flow = args.microflow
  if (flow)
    return {
      system: systemPrompt(args.project),
      prompt: [
        `Here is the current microflow:\n${args.html}`,
        args.script
          ? `Its current prototype script:\n\`\`\`js\n${args.script}\n\`\`\``
          : 'It has no prototype script yet.',
        microflowNote(flow.width, flow.height, usesVocabulary(args.html)),
        `Apply this change: ${args.request}`,
        referenceNote(args.imageCount),
        `Keep everything else the same, including every data-dv-id and data-part hook, and keep the interaction working. Respond with one <screen name="..." rationale="..."> block containing the full updated microflow.`,
        `${PROTOTYPE_FORMAT}\nGive the full updated script (or the current one unchanged if the change needs no new behaviour).`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  return {
    system: systemPrompt(args.project),
    prompt: `Here is the current screen:
${args.html}

Apply this change: ${args.request}
${referenceNote(args.imageCount)}
Keep everything else the same, including every data-dv-id. Respond with one <screen name="..." rationale="..."> block containing the full updated screen.`,
  }
}

/** One pattern for one "Try 3 ways" option (templates.ts MICROFLOW_PATTERNS). */
export interface MicroflowPattern {
  name: string
  idea: string
}

/**
 * "Try 3 ways": the same content as the current microflow, rebuilt around a
 * different interaction pattern. Marker for the mock: "Microflow way N of M:".
 */
export function microflowWayPrompt(args: {
  project: Project
  screen: Screen
  html: string
  request: string
  pattern: MicroflowPattern
  index: number
  count: number
  siblings: string[]
}): Prompt {
  const { width, height } = args.screen.frame
  return {
    system: systemPrompt(args.project),
    prompt: [
      `Microflow way ${args.index + 1} of ${args.count}: ${args.pattern.name}`,
      microflowNote(width, height),
      `Here is the current microflow "${args.screen.name}":\n${args.html}`,
      `Rebuild it around a genuinely different interaction idea so the user can compare ways of doing the same thing, each as a working prototype they can play with: real hover, drag or swipe, state changes and motion. Keep the same content, purpose and design-system styling; change how the user moves between and reveals things.`,
      args.request && `What the user wants to explore: ${args.request}`,
      `Your pattern: ${args.pattern.name}: ${args.pattern.idea}.`,
      args.siblings.length &&
        `Other ways are being made in parallel (${args.siblings.join(', ')}); make yours clearly different from them and from the current version.`,
      microflowFormat('2-4 word name of the pattern', 'one sentence on how this way feels to use'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}

export function elementVariantPrompt(args: {
  project: Project
  screenHtml: string
  elementHtml: string
  request: string
  direction: string | VariantPlan
  siblings?: string[]
  imageCount?: number
}): Prompt {
  const direction =
    typeof args.direction === 'string'
      ? `Direction: ${args.direction}.`
      : `Brief for this alternative:\n${planText(args.direction)}`
  return {
    system: systemPrompt(args.project),
    prompt: [
      `Full screen for context:\n${args.screenHtml}`,
      `Redesign only this element:\n${args.elementHtml}`,
      `Request: ${args.request || 'Give a fresh alternative.'}`,
      referenceNote(args.imageCount),
      direction,
      args.siblings?.length &&
        `Other alternatives are being made in parallel (${args.siblings.join(', ')}); make yours clearly different.`,
      `It must fit in the same place in the layout and keep the same purpose and content unless asked. Respond with exactly one block:
<element name="2-4 word name" rationale="one sentence">...one root element...</element>`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}

/**
 * Small direct edit on a selected element, as id-addressed operations
 * (see edits.ts). Nothing outside the element is regenerated.
 */
export function directEditPrompt(args: {
  project: Project
  screenHtml: string
  elementHtml: string
  elementId: string
  request: string
  imageCount?: number
}): Prompt {
  return {
    system: systemPrompt(args.project),
    prompt: `Full screen for context:
${args.screenHtml}

The user selected element ${args.elementId}:
${args.elementHtml}

Change requested: ${args.request}
${referenceNote(args.imageCount)}

Make the smallest change that does this, touching only the selected element and its descendants (address them by data-dv-id). Respond with json only, {"ops": [...]}, using these operations:
{"op":"class","id":"el_…","add":["…"],"remove":["…"]}   add/remove Tailwind classes (token classes only)
{"op":"setClass","id":"el_…","value":"…"}               replace the class list
{"op":"text","id":"el_…","value":"…"}                   replace text of an element with no child elements
{"op":"attr","id":"el_…","name":"…","value":"…"|null}   set or remove an attribute (no style, no event handlers)
{"op":"replace","id":"el_…","html":"<…>"}               replace an element with new markup (one root)
{"op":"insert","id":"el_…","position":"prepend|append|before|after","html":"<…>"}  add new markup (before/after only for descendants)
{"op":"remove","id":"el_…"}                              remove a descendant`,
  }
}

export type ScreenshotMode = 'faithful' | 'restyled' | 'improved'

const SCREENSHOT_MODES: Record<ScreenshotMode, string> = {
  faithful:
    'Rebuild it as closely as possible: same layout, structure, order, proportions and content. Only colours and fonts change, mapped to the closest design-system tokens.',
  restyled:
    'Keep the structure and content, but restyle it fully in this design system (its colours, type, radius, density and component classes).',
  improved:
    'Keep the content and purpose, but improve the layout and hierarchy where the original is weak, in this design system.',
}

/**
 * Screenshot → editable screen: the model reads the attached image and writes
 * the screen as HTML in the design system. It also reports the device.
 */
export function screenshotToScreenPrompt(args: {
  project: Project
  name: string
  mode: ScreenshotMode
  request?: string
  imageCount: number
}): Prompt {
  const many = args.imageCount > 1
  return {
    system: systemPrompt(args.project),
    prompt: [
      `The attached ${many ? `${args.imageCount} images are screenshots` : 'image is a screenshot'} of an app or website. Turn ${many ? 'the first one (the others show more of the same product)' : 'it'} into an editable screen called "${args.name}".`,
      SCREENSHOT_MODES[args.mode],
      'Copy all visible text exactly. Recreate icons as inline SVG, logos as simple text or SVG, and photos as picsum.photos images with similar framing. Use the design-system tokens for every colour, even where the screenshot uses other colours.',
      args.request && `Also: ${args.request}`,
      `Decide whether the screenshot is a phone, tablet or desktop screen and design for that width (${Object.entries(
        DEVICE_SIZES,
      )
        .map(([k, v]) => `${k} ${v.width}px`)
        .join(', ')}).`,
      `Respond with exactly one block:
<screen name="2-4 word name" rationale="one sentence on what the screen is" device="desktop|laptop|tablet|mobile">
...html...
</screen>`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}

/** Ask for a corrected version when output broke design-system rules. */
export function repairTokensPrompt(args: {
  project: Project
  kind: 'screen' | 'element'
  html: string
  violations: string[]
}): Prompt {
  return {
    system: systemPrompt(args.project),
    prompt: `This ${args.kind} breaks the design-system rules:
${args.violations.map((v) => `- ${v}`).join('\n')}

${args.html}

Replace each hard-coded colour or font with the closest semantic token utility and change nothing else (same structure, copy and data-dv-id values). Respond with exactly one block:
<${args.kind} name="same name" rationale="same rationale">...html...</${args.kind}>`,
  }
}

export function designSystemPrompt(args: {
  project: Project
  request: string
  section?: TokenSection
  direction: string | VariantPlan
  imageCount?: number
}): Prompt {
  const current = JSON.stringify(args.project.designSystem.tokens, null, 2)
  const direction =
    typeof args.direction === 'string'
      ? `Direction: ${args.direction}.`
      : `Brief for this option:\n${planText(args.direction)}`
  return {
    system: `You are a senior brand and design-systems designer. You produce cohesive, accessible design tokens (WCAG AA contrast for every foreground/background pair, e.g. primary-foreground on primary).`,
    prompt: `Product brief:
${describeDesignSystem(args.project.designSystem)}

Current tokens:
${current}

Request: ${args.request || 'Propose a design system for this product.'}
${args.section ? `Only change the "${args.section}" section; copy every other section unchanged.` : 'You may change every section.'}
${direction}
${referenceNote(args.imageCount, 'system')}
Keep every existing colour key (you may add new ones). Font families must be real Google Fonts.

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
  /** Offer the element-edit route (callers that handle it opt in). */
  allowElementEdit?: boolean
}): Prompt {
  const edit = args.allowElementEdit
  return {
    system: `You route requests in a design tool. Screens: ${args.project.screens.map((s) => `"${s.name}" (${s.id})`).join(', ') || 'none'}.`,
    prompt: `Selection: ${args.selection || 'nothing'}
User: ${args.message}

Classify as json, one of:
{"kind":"add-screen","name":"...","request":"..."}
{"kind":"screen-variants","screenId":"...","request":"..."}
{"kind":"extend-screen","screenId":"...","request":"..."}
{"kind":"edit-screen","screenId":"...","request":"..."}
{"kind":"element-variants","request":"..."}
${edit ? '{"kind":"element-edit","request":"..."}\n' : ''}{"kind":"design-system","section":"colors|typography|radius|spacing|shadows|null","request":"..."}
{"kind":"reply","text":"..."}
Use extend-screen when they want to add sections or content to an existing page (more sections, the rest of the page, below the hero, a pricing or FAQ section on this page); screen-variants only to rethink the whole page.${edit ? '\nUse element-edit for a small, specific change to the selected element (size, colour token, text, spacing); element-variants when the user wants options for it.' : ''}`,
  }
}

const HISTORY_TURNS = 10
const HISTORY_CHARS = 600

/**
 * One chat turn = one streaming AI call (features/chat/controller.ts). The
 * model first replies in prose, streamed into the bubble, then optionally adds
 * one <action>{json}</action> using the engine's ChatIntent vocabulary.
 * Moved here from features/chat/turn.ts so all prompts live together; the
 * parser (parseTurn / visibleReply) stays with the chat feature.
 */
export function chatTurnPrompt(args: {
  project: Project
  history: ChatMessage[]
  message: string
  selection: string
  imageCount: number
  /** Offer the element-edit action (callers that route it opt in). */
  allowElementEdit?: boolean
}): Prompt {
  const { project } = args
  const screens =
    project.screens.map((s) => `- "${s.name}" (id ${s.id}, ${s.device})`).join('\n') || '- none yet'
  const history = args.history
    .filter((m) => m.role !== 'system' && m.content.trim() && m.status !== 'streaming')
    .slice(-HISTORY_TURNS)
    .map((m) => {
      const c =
        m.content.length > HISTORY_CHARS ? `${m.content.slice(0, HISTORY_CHARS)}…` : m.content
      return `${m.role === 'user' ? 'User' : 'You'}: ${c}`
    })
    .join('\n')
  const edit = args.allowElementEdit

  return {
    system: `You are the design partner inside Variant, a tool where people design app and web screens on a canvas. Every request makes several variants for the user to pick from. You are warm, brief and concrete, like a senior product designer pairing with them.

Product and design system:
${describeDesignSystem(project.designSystem)}

Screens on the canvas:
${screens}`,
    prompt: `${history ? `Conversation so far:\n${history}\n\n` : ''}Selected on the canvas: ${args.selection || 'nothing'}
${args.imageCount ? `The user attached ${args.imageCount} reference image${args.imageCount > 1 ? 's' : ''}.\n` : ''}User: ${args.message}

First reply to the user in one to three short sentences (markdown allowed). If they asked a question, answer it. If they want something made or changed, say what you'll do.
Then, only if something should be made or changed, add exactly one action on its own line:
<action>{"kind": "...", ...}</action>
Actions:
{"kind":"add-screen","name":"2-3 word page name","request":"what the page needs"}
{"kind":"screen-variants","screenId":"<id>","request":"what to explore"}
{"kind":"extend-screen","screenId":"<id>","request":"which sections to add to the page"}
{"kind":"edit-screen","screenId":"<id>","request":"the exact change"}
{"kind":"element-variants","request":"what to explore for the selected element"}
${edit ? '{"kind":"element-edit","request":"the exact change to the selected element"}\n' : ''}{"kind":"design-system","section":"colors|typography|radius|spacing|shadows|null","request":"..."}
Use edit-screen for a small precise change. Use extend-screen when they want to add sections or content to an existing page (the rest of the page, sections below the hero, a features or pricing section on this page): it keeps what's there and makes options for the new sections only. Use screen-variants only when they want to rethink the whole page.${edit ? ' Use element-edit for a small precise change to the selected element, element-variants when they want options for it.' : ''} Use the selected screen's id when they say "this". ${args.imageCount ? 'Put a short description of the reference images (layout, style, notable details) into the request so the designer can use it.' : ''}
No action for questions, thanks or chat.`,
  }
}
