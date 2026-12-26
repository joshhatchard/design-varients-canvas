import { Fragment, type ReactNode } from 'react'
import { parseBlocks } from './markdown-blocks'

/**
 * Tiny, safe markdown for chat bubbles: paragraphs, "- " / "1. " lists,
 * **bold**, *italic* and `code`. Builds React nodes (never innerHTML), so
 * model output can't inject markup.
 */
export function Markdown({ text }: { text: string }) {
  return <>{renderBlocks(text)}</>
}

function renderBlocks(text: string): ReactNode[] {
  return parseBlocks(text).map((b, i) => {
    if (b.kind === 'p')
      return (
        <p key={i} className="[&:not(:first-child)]:mt-2.5">
          {b.lines.map((l, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {inline(l)}
            </Fragment>
          ))}
        </p>
      )
    const List = b.kind
    return (
      <List
        key={i}
        className={`${b.kind === 'ul' ? 'list-disc' : 'list-decimal'} space-y-2.5 pl-4 [&:not(:first-child)]:mt-2.5`}
      >
        {b.items.map((it, j) => (
          <li key={j}>
            {it.split('\n').map((l, k) => (
              <div key={k} className={k > 0 ? 'mt-1' : undefined}>
                {inline(l)}
              </div>
            ))}
          </li>
        ))}
      </List>
    )
  })
}

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g

function inline(s: string): ReactNode[] {
  return s.split(INLINE).map((part, i) => {
    if (!part) return null
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1)
      return (
        <code key={i} className="rounded bg-black/20 px-1 font-mono text-[0.92em]">
          {part.slice(1, -1)}
        </code>
      )
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      )
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2)
      return <em key={i}>{part.slice(1, -1)}</em>
    return <Fragment key={i}>{part}</Fragment>
  })
}
