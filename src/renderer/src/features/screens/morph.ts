/**
 * Minimal DOM morph used inside the screen iframe: makes `target`'s children
 * match `source`'s children while reusing existing nodes, so a streamed update
 * only touches what changed. That means no flicker, images don't reload and
 * scroll position stays put as the screen grows chunk by chunk.
 *
 * Elements are matched by `data-dv-id` when both sides have one, otherwise by
 * position and tag. Source nodes may be moved into the target.
 *
 * IMPORTANT: this function is injected into the iframe with `toString()`, so it
 * must not reference anything outside its own body (no imports, no helpers at
 * module level).
 */
export function morphChildren(target: Node, source: Node): void {
  const ID = 'data-dv-id'
  const idOf = (n: Node | null): string | null =>
    n && n.nodeType === 1 ? (n as Element).getAttribute(ID) : null

  const same = (a: Node, b: Node): boolean => {
    if (a.nodeType !== b.nodeType) return false
    if (a.nodeType !== 1) return true
    const ea = a as Element
    const eb = b as Element
    if (ea.tagName !== eb.tagName) return false
    const ia = ea.getAttribute(ID)
    const ib = eb.getAttribute(ID)
    return !ia || !ib || ia === ib
  }

  const syncAttrs = (to: Element, from: Element) => {
    for (const a of Array.from(to.attributes))
      if (!from.hasAttribute(a.name)) to.removeAttribute(a.name)
    for (const a of Array.from(from.attributes))
      if (to.getAttribute(a.name) !== a.value) to.setAttribute(a.name, a.value)
  }

  const morphNode = (to: Node, from: Node) => {
    if (to.nodeType === 1) {
      syncAttrs(to as Element, from as Element)
      const tag = (to as Element).tagName
      // Form controls keep their live value in a property, not the attribute.
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        const v = (from as HTMLInputElement).value
        if ((to as HTMLInputElement).value !== v) (to as HTMLInputElement).value = v
      }
      walk(to, from)
    } else if (to.nodeValue !== from.nodeValue) to.nodeValue = from.nodeValue
  }

  const walk = (parent: Node, src: Node) => {
    // Index keyed children of the target so moved elements are reused.
    const keyed = new Map<string, Node>()
    for (let c = parent.firstChild; c; c = c.nextSibling) {
      const id = idOf(c)
      if (id) keyed.set(id, c)
    }
    let cur = parent.firstChild
    let next = src.firstChild
    while (next) {
      const after = next.nextSibling
      const id = idOf(next)
      let match: Node | null = null
      if (id && keyed.has(id)) match = keyed.get(id)!
      else if (cur && !(idOf(cur) && id && idOf(cur) !== id) && same(cur, next)) match = cur
      if (match && same(match, next)) {
        if (match !== cur) parent.insertBefore(match, cur)
        const mid = idOf(match)
        if (mid) keyed.delete(mid)
        morphNode(match, next)
        cur = match.nextSibling
      } else {
        parent.insertBefore(next, cur) // moves the source node into place
      }
      next = after
    }
    while (cur) {
      const after = cur.nextSibling
      parent.removeChild(cur)
      cur = after
    }
  }

  walk(target, source)
}
