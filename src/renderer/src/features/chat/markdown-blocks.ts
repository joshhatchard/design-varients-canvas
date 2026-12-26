/** Split chat text into paragraphs and lists (see markdown.tsx). */
export type Block = { kind: 'p'; lines: string[] } | { kind: 'ul' | 'ol'; items: string[] }

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = []
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    const ul = /^\s*[-*•]\s+(.*)$/.exec(line)
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    const last = blocks[blocks.length - 1]
    if (ul || ol) {
      const kind = ul ? 'ul' : 'ol'
      const item = (ul ?? ol)![1]!
      if (last?.kind === kind) last.items.push(item)
      else blocks.push({ kind, items: [item] })
    } else if (!line.trim()) {
      if (last && !(last.kind === 'p' && last.lines.length === 0))
        blocks.push({ kind: 'p', lines: [] })
    } else if (last?.kind === 'p') last.lines.push(line)
    // An indented line under a list item continues that item.
    else if (last && /^\s/.test(line)) last.items[last.items.length - 1] += `\n${line.trim()}`
    else blocks.push({ kind: 'p', lines: [line] })
  }
  return blocks.filter((b) => (b.kind === 'p' ? b.lines.length > 0 : b.items.length > 0))
}
