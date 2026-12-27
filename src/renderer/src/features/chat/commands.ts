import type { TokenSection } from '@shared/types'

/**
 * Chat commands that run without asking the AI what was meant:
 * - slash commands: /page, /variants, /edit, /flow, /system, /interview, /help
 * - plain "add a pricing page" style requests, so the common case is instant
 *   and deterministic (and works with the offline mock provider).
 */

export type ChatCommand =
  | { kind: 'add-page'; name: string; request: string }
  | { kind: 'variants'; request: string }
  | { kind: 'edit'; request: string }
  | { kind: 'microflow'; request: string }
  | { kind: 'system'; section: TokenSection | null; request: string }
  | { kind: 'screenshot'; name: string; request: string }
  | { kind: 'interview' }
  | { kind: 'help' }
  | { kind: 'unknown'; command: string }

export interface CommandInfo {
  name: string
  args: string
  description: string
  example: string
}

export const COMMANDS: CommandInfo[] = [
  {
    name: 'page',
    args: '<name>: <what it needs>',
    description: 'Add a new page with variants',
    example: '/page Pricing: three plans and an FAQ',
  },
  {
    name: 'variants',
    args: '[what to try]',
    description: 'Variants of the selected screen or element',
    example: '/variants bolder hero',
  },
  {
    name: 'edit',
    args: '<change>',
    description: 'Change the selected screen directly',
    example: '/edit make the heading shorter',
  },
  {
    name: 'flow',
    args: '[what the interaction does]',
    description: 'A new microflow, or 3 ways to do the selected one',
    example: '/flow a menu that opens from the avatar',
  },
  {
    name: 'system',
    args: '[colors|typography|radius|spacing|shadows|components] [idea]',
    description: 'Design system options (attach a screenshot to match its style)',
    example: '/system colors warmer',
  },
  {
    name: 'screenshot',
    args: '[name][: changes]',
    description: 'Turn an attached screenshot into an editable screen',
    example: '/screenshot Checkout: skip the cookie banner',
  },
  {
    name: 'interview',
    args: '',
    description: 'Redo the project interview',
    example: '/interview',
  },
  { name: 'help', args: '', description: 'Show what I can do', example: '/help' },
]

const SECTION_ALIASES: Record<string, TokenSection> = {
  color: 'colors',
  colors: 'colors',
  colour: 'colors',
  colours: 'colors',
  palette: 'colors',
  type: 'typography',
  typography: 'typography',
  font: 'typography',
  fonts: 'typography',
  radius: 'radius',
  radii: 'radius',
  corners: 'radius',
  spacing: 'spacing',
  density: 'spacing',
  shadow: 'shadows',
  shadows: 'shadows',
  component: 'components',
  components: 'components',
  buttons: 'components',
}

/** "sign up" → "Sign up", "about us" → "About us". */
export function pageName(raw: string): string {
  const words = raw
    .trim()
    .replace(/[^\p{L}\p{N}\s&'-]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
  const joined = words.join(' ')
  return joined ? joined[0]!.toUpperCase() + joined.slice(1) : 'New page'
}

export function parseSlashCommand(text: string): ChatCommand | null {
  const m = /^\/(\w+)\s*([\s\S]*)$/.exec(text.trim())
  if (!m) return null
  const cmd = m[1]!.toLowerCase()
  const rest = m[2]!.trim()
  switch (cmd) {
    case 'page':
    case 'screen':
    case 'add': {
      if (!rest) return { kind: 'unknown', command: cmd }
      const split = /^(.+?)\s*(?::|\s-\s|\s—\s|\s–\s)\s*([\s\S]+)$/.exec(rest)
      const name = split ? split[1]! : rest.split(/\s+/).slice(0, 3).join(' ')
      return {
        kind: 'add-page',
        name: pageName(name),
        request: split ? `${pageName(name)} page: ${split[2]}` : rest,
      }
    }
    case 'variants':
    case 'variant':
    case 'v':
      return { kind: 'variants', request: rest }
    case 'edit':
      return rest ? { kind: 'edit', request: rest } : { kind: 'unknown', command: cmd }
    case 'flow':
    case 'microflow':
    case 'ways':
      return { kind: 'microflow', request: rest }
    case 'system':
    case 'ds': {
      const [first = '', ...more] = rest.split(/\s+/)
      const section = SECTION_ALIASES[first.toLowerCase()] ?? null
      return {
        kind: 'system',
        section,
        request: (section ? more.join(' ') : rest).trim(),
      }
    }
    case 'screenshot':
    case 'import': {
      const split = /^(.*?)\s*:\s*([\s\S]*)$/.exec(rest)
      const name = (split ? split[1]! : rest).trim()
      return {
        kind: 'screenshot',
        name: name ? pageName(name) : '',
        request: (split?.[2] ?? '').trim(),
      }
    }
    case 'interview':
      return { kind: 'interview' }
    case 'help':
    case '?':
      return { kind: 'help' }
    default:
      return { kind: 'unknown', command: cmd }
  }
}

/**
 * "Add a pricing page", "create a sign up screen with Google login",
 * "design another landing page" → a new page. Edits of existing pages
 * ("make the pricing page darker") don't match.
 */
const PAGE_REQUEST =
  /^(?:(?:please|can you|could you|let'?s|now)\s+)*(?:(add|create|design|build|generate|make)\s+(?:me\s+|us\s+)?(?:(a|an|another|one more)\s+)?(?:new\s+)?)([\p{L}\p{N}&' -]{2,40}?)\s+(page|screen|view)s?\b(.*)$/iu

export function detectPageRequest(text: string): { name: string; request: string } | null {
  const t = text.trim().replace(/[.!?]+$/, '')
  const m = PAGE_REQUEST.exec(t)
  if (!m) return null
  const [, verb = '', article, noun = '', , tail = ''] = m
  // "make" only adds a page with an article ("make a page"), never "make the page …".
  if (verb.toLowerCase() === 'make' && !article) return null
  const words = noun.trim().split(/\s+/)
  if (words.length > 4 || /^(the|this|that|my|our|it)$/i.test(words[0]!)) return null
  // "add a hero to the pricing page" is an edit, not a new page.
  if (/\b(to|on|in|into)\s+(the|this|my|our)\b/i.test(noun)) return null
  if (tail && !/^\s*(for|with|that|which|showing|where|like|about|,|:|-)/i.test(tail)) return null
  return { name: pageName(noun), request: text.trim() }
}

export function helpText(): string {
  return [
    'Here’s what I can do:',
    '',
    ...COMMANDS.map((c) => `- \`/${c.name}${c.args ? ` ${c.args}` : ''}\` ${c.description}`),
    '',
    'Or just ask in your own words, like “add a pricing page” or “make the hero bolder”. Select a screen or element on the canvas first to work on it. You can attach or paste images as references.',
  ].join('\n')
}
