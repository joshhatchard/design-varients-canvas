/**
 * Parsers for model output. Models are asked to wrap results in simple tags so
 * output can be parsed while streaming and survives chatter around it.
 *
 * Everything here is string based (no DOMParser) so it runs in the main
 * process, the renderer and tests alike.
 */

export interface ParsedScreen {
  name?: string
  rationale?: string
  html: string
  /** False while the closing tag hasn't streamed in yet. */
  complete: boolean
  /** Device the model designed for, when it said (screenshot import). */
  device?: 'desktop' | 'laptop' | 'tablet' | 'mobile'
  /**
   * Design-system problems found in the html (hard-coded colours, fonts...).
   * Set by the engine after a run; empty or absent means clean.
   */
  violations?: string[]
  /**
   * A microflow's prototype script (vanilla JS), when the model wrote one
   * (see extractPrototypeScript). Never part of `html`.
   */
  script?: string
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
}

function decodeEntities(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (all, e: string) => ENTITIES[e] ?? all)
}

/** Read an attribute from a tag's attribute string. Accepts "double", 'single' or bare values. */
export function readAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i')
  const m = re.exec(attrs)
  if (!m) return undefined
  return decodeEntities(m[1] ?? m[2] ?? m[3] ?? '')
}

/**
 * While streaming, the text can end in the middle of a tag (`<div cla`) or an
 * entity (`&am`). Rendering that shows junk, so cut back to the last point
 * where the markup is well formed. Unclosed elements are fine: browsers close
 * them.
 */
export function trimPartialMarkup(html: string): string {
  const lt = html.lastIndexOf('<')
  const gt = html.lastIndexOf('>')
  let out = lt > gt ? html.slice(0, lt) : html
  // A partial comment `<!-- ...` without its end.
  const c = out.lastIndexOf('<!--')
  if (c >= 0 && out.indexOf('-->', c) < 0) out = out.slice(0, c)
  // A partial entity at the very end.
  out = out.replace(/&[#a-z0-9]{0,8}$/i, '')
  return out
}

function stripFences(s: string): string {
  return s
    .replace(/^\s*```[a-z]*[ \t]*\n?/i, '')
    .replace(/\n?[ \t]*```[a-z]*\s*$/i, '')
    .replace(/\n?[ \t]*`{1,2}$/, '')
}

/**
 * Remove anything that could run code: scripts, iframes/objects/embeds, inline
 * event handlers and javascript: URLs. The iframe sandbox is the real guard;
 * this keeps stored markup clean and matches "no scripts" in the prompts.
 */
export function sanitizeModelHtml(html: string): string {
  return (
    html
      // Paired elements with their content.
      .replace(/<(script|iframe|object|embed|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '')
      // Unpaired or unclosed opening tags of the same kind (streaming, self-closing).
      .replace(/<(script|iframe|object|embed|noscript|template|base|meta|link)\b[^>]*>/gi, '')
      .replace(/<\/(script|iframe|object|embed|noscript|template)\s*>/gi, '')
      // on*="..." handlers.
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      // javascript: / vbscript: / data:text/html URLs in href/src/action etc.
      .replace(
        /(\s(?:href|src|action|formaction|xlink:href)\s*=\s*)(["']?)\s*(?:javascript|vbscript|data:text\/html)[^"'\s>]*\2/gi,
        '$1$2#$2',
      )
  )
}

function parseBlocks(text: string, tag: string): ParsedScreen[] {
  const out: ParsedScreen[] = []
  const re = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)(<\\/${tag}\\s*>|$)`, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const [, attrs = '', body = '', close] = m
    const complete = !!close
    let html = stripFences(body)
    if (!complete) html = trimPartialMarkup(html)
    const device = readAttr(attrs, 'device')?.toLowerCase()
    out.push({
      name: readAttr(attrs, 'name'),
      rationale: readAttr(attrs, 'rationale'),
      ...(device === 'desktop' || device === 'laptop' || device === 'tablet' || device === 'mobile'
        ? { device }
        : {}),
      html: sanitizeModelHtml(html).trim(),
      complete,
    })
    if (!complete) break
  }
  return out
}

/**
 * The opening tag itself can be cut mid-stream (`<screen name="Bo`). Until it
 * closes we have nothing to show, so hide it.
 */
function hidePartialOpenTag(text: string, tag: string): string {
  const i = text.lastIndexOf(`<${tag}`)
  if (i >= 0 && text.indexOf('>', i) < 0) return text.slice(0, i)
  return text
}

/** Extract `<screen ...>...</screen>` blocks (also tolerates a missing closing tag while streaming). */
export function parseScreens(text: string): ParsedScreen[] {
  return parseBlocks(hidePartialOpenTag(text, 'screen'), 'screen')
}

/** Extract `<sections>...</sections>` blocks: new sections to add to a screen. */
export function parseSections(text: string): ParsedScreen[] {
  return parseBlocks(hidePartialOpenTag(text, 'sections'), 'sections')
}

/** Extract `<element>...</element>` blocks for element-level variants. */
export function parseElements(text: string): ParsedScreen[] {
  return parseBlocks(hidePartialOpenTag(text, 'element'), 'element')
}

/**
 * Last resort when a model ignored the tag contract but did return markup
 * (fenced ```html or bare). Returns null when nothing looks like HTML.
 */
export function parseLooseHtml(text: string): ParsedScreen | null {
  const fenced = /```(?:html|xml)?\s*\n([\s\S]*?)```/i.exec(text)
  const candidate = fenced?.[1] ?? text
  const start = candidate.search(
    /<(main|div|section|header|body|nav|article|form|button|a|aside|footer|ul|span)\b/i,
  )
  if (start < 0) return null
  let html = candidate.slice(start)
  const bodyMatch = /<body[^>]*>([\s\S]*?)(<\/body>|$)/i.exec(html)
  if (bodyMatch) html = bodyMatch[1] ?? ''
  html = html.slice(0, html.lastIndexOf('>') + 1)
  if (!html) return null
  return { html: sanitizeModelHtml(html).trim(), complete: true }
}

/**
 * A microflow's prototype script from model output, and the text without it.
 * The contract is a fenced ```js block after the `</screen>` block; also
 * accepted: a ```javascript fence (closed or not), a `<prototype>` or `<script>`
 * element (inside or after the screen block). The script is taken out of the
 * text before the html is parsed, so it never reaches the html (which the
 * sanitiser would strip of scripts anyway). No script gives `script: undefined`.
 */
export function extractPrototypeScript(text: string): { script?: string; rest: string } {
  const patterns = [
    /```(?:js|javascript|mjs)[ \t]*\n([\s\S]*?)```/i,
    // The closing fence left off at the very end.
    /```(?:js|javascript|mjs)[ \t]*\n([\s\S]*)$/i,
    /<prototype\b[^>]*>([\s\S]*?)<\/prototype\s*>/i,
    /<script\b[^>]*>([\s\S]*?)<\/script\s*>/i,
  ]
  let rest = text
  const parts: string[] = []
  for (const re of patterns) {
    const g = new RegExp(re.source, 'gi')
    rest = rest.replace(g, (_all, body: string) => {
      if (body.trim()) parts.push(body.trim())
      return ''
    })
    if (parts.length) break
  }
  const script = parts.join('\n\n').trim()
  return script ? { script, rest } : { rest }
}

/**
 * Find the end of a JSON value that starts at `start` (an `{` or `[`), honouring
 * strings and escapes. Returns the index of the closing bracket or -1.
 */
function matchBracket(s: string, start: number): number {
  const stack: string[] = []
  let inStr = false
  for (let i = start; i < s.length; i++) {
    const ch = s[i]!
    if (inStr) {
      if (ch === '\\') i++
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') inStr = true
    else if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']')
    else if (ch === '}' || ch === ']') {
      if (stack.pop() !== ch) return -1
      if (!stack.length) return i
    }
  }
  return -1
}

/** Small repairs for near-JSON that models like to write: trailing commas, smart quotes. */
function repairJson(s: string): string {
  return s.replace(/[\u201c\u201d]/g, '"').replace(/,(\s*[}\]])/g, '$1')
}

function tryParse<T>(s: string): T | undefined {
  try {
    return JSON.parse(s) as T
  } catch {
    try {
      return JSON.parse(repairJson(s)) as T
    } catch {
      return undefined
    }
  }
}

/** First JSON object or array in the text (fenced or bare). */
export function parseJson<T>(text: string): T {
  const fences = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((m) => m[1] ?? '')
  for (const candidate of [...fences, text]) {
    let from = 0
    for (;;) {
      const rel = candidate.slice(from).search(/[[{]/)
      if (rel < 0) break
      const start = from + rel
      const end = matchBracket(candidate, start)
      if (end > start) {
        const parsed = tryParse<T>(candidate.slice(start, end + 1))
        if (parsed !== undefined) return parsed
      }
      from = start + 1
    }
  }
  if (!/[[{]/.test(text)) throw new Error('No JSON found in model output')
  throw new Error('Could not parse JSON in model output')
}
