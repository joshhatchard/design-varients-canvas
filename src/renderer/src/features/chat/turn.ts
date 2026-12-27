import type { ChatIntent } from '@shared/ai/engine'
import { parseJson } from '@shared/ai/parse'
import { describeDesignSystem, type Prompt } from '@shared/ai/prompts'
import type { ChatMessage, Project, ScreenId, TokenSection } from '@shared/types'

/**
 * One chat turn = one streaming AI call. The model first replies in prose
 * (streamed into the chat bubble as it arrives), then optionally adds one
 * <action>{json}</action> tag saying what to do. The action vocabulary is the
 * engine's ChatIntent, so dispatch is shared with intent routing.
 *
 * TODO(engine workstream): this builder could move into shared/ai/prompts.ts.
 */

const HISTORY_TURNS = 10
const HISTORY_CHARS = 600

export function chatTurnPrompt(args: {
  project: Project
  history: ChatMessage[]
  message: string
  selection: string
  imageCount: number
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
{"kind":"edit-screen","screenId":"<id>","request":"the exact change"}
{"kind":"element-variants","request":"what to explore for the selected element"}
{"kind":"element-edit","request":"the exact change to the selected element"}
{"kind":"design-system","section":"colors|typography|radius|spacing|shadows|components|null","request":"..."}
Use edit-screen or element-edit (when an element is selected) for a small precise change, variants when they want options. Use the selected screen's id when they say "this". ${args.imageCount ? 'Put a short description of the reference images (layout, style, notable details) into the request so the designer can use it.' : ''}
No action for questions, thanks or chat.`,
  }
}

export interface ParsedTurn {
  reply: string
  action: ChatIntent | null
}

const SECTIONS = new Set<TokenSection>([
  'colors',
  'typography',
  'radius',
  'spacing',
  'shadows',
  'components',
])

/** Validate a loose intent object from the model. */
export function toIntent(raw: unknown): ChatIntent | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const s = (k: string) => (typeof r[k] === 'string' ? (r[k] as string).trim() : '')
  switch (r.kind) {
    case 'add-screen':
      return s('name') ? { kind: 'add-screen', name: s('name'), request: s('request') } : null
    case 'screen-variants':
    case 'extend-screen':
    case 'edit-screen':
      return s('screenId')
        ? { kind: r.kind, screenId: s('screenId') as ScreenId, request: s('request') }
        : null
    case 'element-variants':
      return { kind: 'element-variants', request: s('request') }
    case 'element-edit':
      return s('request') ? { kind: 'element-edit', request: s('request') } : null
    case 'design-system': {
      const section = SECTIONS.has(r.section as TokenSection) ? (r.section as TokenSection) : null
      return { kind: 'design-system', section, request: s('request') }
    }
    case 'reply':
      return { kind: 'reply', text: s('text') }
    default:
      return null
  }
}

/** Where an answer turns into bare JSON (no <action> tag): never shown to the user. */
const BARE_JSON = /^\s*(?:```(?:json)?\s*)?\{\s*(?:"|$)|(?:```(?:json)?\s*)?\{\s*"kind"\s*:/i

/** The part of a (possibly still streaming) response to show in the bubble. */
export function visibleReply(text: string): string {
  let t = text
  const open = t.search(/<action\b/i)
  if (open >= 0) t = t.slice(0, open)
  else {
    // Hide a tag that has started streaming but isn't complete yet ("<act").
    const partial = /<a?c?t?i?o?n?$/i.exec(t)
    if (partial && partial[0].length > 0) t = t.slice(0, partial.index)
  }
  const json = t.search(BARE_JSON)
  if (json >= 0) t = t.slice(0, json)
  return t.replace(/```(?:json)?\s*$/i, '').trim()
}

/** Parse a finished response. Also accepts a bare intent JSON (classifier style). */
export function parseTurn(text: string): ParsedTurn {
  const tag = /<action\b[^>]*>([\s\S]*?)(?:<\/action>|$)/i.exec(text)
  if (tag) {
    let action: ChatIntent | null
    try {
      action = toIntent(parseJson(tag[1]!))
    } catch {
      action = null
    }
    if (action?.kind === 'reply') return { reply: action.text || visibleReply(text), action: null }
    return { reply: visibleReply(text), action }
  }
  const trimmed = text.trim()
  const json = trimmed.search(BARE_JSON)
  if (json >= 0) {
    const reply = visibleReply(trimmed)
    try {
      const intent = toIntent(parseJson(trimmed.slice(json)))
      if (intent?.kind === 'reply') return { reply: intent.text || reply, action: null }
      if (intent) return { reply, action: intent }
    } catch {
      // Broken or cut-off JSON: say so below instead of showing it.
    }
    return { reply: reply || 'That answer didn’t come through properly. Try again.', action: null }
  }
  return { reply: trimmed, action: null }
}
