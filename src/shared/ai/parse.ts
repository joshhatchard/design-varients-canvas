/**
 * Parsers for model output. Models are asked to wrap results in simple tags so
 * output can be parsed while streaming and survives chatter around it.
 */

export interface ParsedScreen {
  name?: string
  rationale?: string
  html: string
  /** False while the closing tag hasn't streamed in yet. */
  complete: boolean
}

const attr = (attrs: string, name: string): string | undefined => {
  const m = new RegExp(`${name}="([^"]*)"`).exec(attrs)
  return m?.[1]
}

/** Extract `<screen ...>...</screen>` blocks (also tolerates a missing closing tag while streaming). */
export function parseScreens(text: string): ParsedScreen[] {
  const out: ParsedScreen[] = []
  const re = /<screen\b([^>]*)>([\s\S]*?)(<\/screen>|$)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const [, attrs = '', body = '', close] = m
    out.push({
      name: attr(attrs, 'name'),
      rationale: attr(attrs, 'rationale'),
      html: stripFences(body).trim(),
      complete: close === '</screen>',
    })
    if (!close) break
  }
  return out
}

/** Extract `<element>...</element>` blocks for element-level variants. */
export function parseElements(text: string): ParsedScreen[] {
  return parseScreens(text.replace(/<(\/?)element\b/g, '<$1screen'))
}

function stripFences(s: string): string {
  return s.replace(/^\s*```[a-z]*\n?/i, '').replace(/\n?```\s*$/i, '')
}

/** First JSON object or array in the text (fenced or bare). */
export function parseJson<T>(text: string): T {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  const candidate = fenced?.[1] ?? text
  const start = candidate.search(/[[{]/)
  if (start < 0) throw new Error('No JSON found in model output')
  const open = candidate[start]
  const close = open === '{' ? '}' : ']'
  const end = candidate.lastIndexOf(close)
  if (end < start) throw new Error('Unterminated JSON in model output')
  return JSON.parse(candidate.slice(start, end + 1)) as T
}
