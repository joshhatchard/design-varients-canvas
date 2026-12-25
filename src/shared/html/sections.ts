import { normalizeScreenHtml } from './element-ids'

/**
 * Add new sections to an existing screen without touching what's there.
 *
 * The fragment's top-level elements go inside the screen's root element,
 * before its footer if it has one (a direct child <footer>, or the last direct
 * child with role="contentinfo"), otherwise at the end. Existing elements keep
 * their data-dv-id values; new ones get fresh ids.
 */
export function appendSections(screenHtml: string, fragment: string): string {
  const doc = new DOMParser().parseFromString(`<body>${screenHtml}</body>`, 'text/html')
  const body = doc.body
  const root = body.firstElementChild ?? body
  const frag = new DOMParser().parseFromString(`<body>${fragment}</body>`, 'text/html').body
  const added = Array.from(frag.children)
  if (!added.length) throw new Error('No new sections came back')
  const children = Array.from(root.children)
  const footer = [...children]
    .reverse()
    .find((el) => el.tagName === 'FOOTER' || el.getAttribute('role') === 'contentinfo')
  for (const el of added) {
    const node = doc.importNode(el, true)
    if (footer) root.insertBefore(node, footer)
    else root.appendChild(node)
  }
  return normalizeScreenHtml(body.innerHTML, { previous: screenHtml })
}
