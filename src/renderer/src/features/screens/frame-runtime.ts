/**
 * The script that runs inside every screen iframe and speaks protocol.ts.
 *
 * It is written as a real function so it is type-checked and unit-tested, then
 * injected into the srcdoc with `toString()` (see srcdoc.ts). It must therefore
 * be self-contained: it may use browser globals and its two arguments, nothing
 * from this module or any import.
 *
 * What it does:
 * - reports hover / click / double-click on `[data-dv-id]` elements (select mode)
 * - reports boxes (viewport rects + tag) for the elements the app tracks plus
 *   the hovered one, whenever layout may have changed (scroll, resize, new html,
 *   theme, fonts, images), so the app can draw outlines over the frame
 * - applies html updates with a DOM morph (no flicker while streaming)
 * - forwards wheel and key events so canvas gestures and shortcuts still work
 *   while the pointer or focus is inside the frame
 * - edits text in place on `edit-text` (contentEditable on elements that hold
 *   only text and inline formatting); Enter, blur or a click elsewhere commits
 *   (`text-edit` with the new inner HTML), Escape cancels. While editing, keys
 *   stay in the frame instead of being forwarded as shortcuts.
 * - drags the selected element (when the app says it is movable): reports where
 *   it would land (`element-drag`) and, on release, the move (`element-move`).
 *   The app makes the change; Escape cancels. An element with a fixed spot (a
 *   drawn shape or text) follows the pointer instead (`element-place`).
 * - runs microflow interactions (shared/microflows/vocabulary.ts) in
 *   prototype mode: a click on `[data-dv-action]` toggles, shows, hides or
 *   steps the named targets by rewriting their `data-dv-state`, which Tailwind
 *   data variants style. Starting states are filled in on load and on new html.
 *   A press anywhere posts `activate`, so the app can select the frame.
 */
export interface FrameRuntimeConfig {
  frameId: string
  interactive: boolean
  /**
   * The device viewport height. Frames on the canvas grow to their content,
   * so `100vh` inside them is pinned to this instead of the iframe's height
   * (otherwise a min-h-screen hero would grow with the frame, forever).
   */
  viewportHeight?: number | null
}

export function frameRuntime(
  config: FrameRuntimeConfig,
  morph: (target: Node, source: Node) => void,
): void {
  const FRAME = config.frameId
  let interactive = config.interactive
  let hoverId: string | null = null
  let selectedId: string | null = null
  let movable = false
  let tracked: string[] = []
  let lastBoxes = ''
  let rafPending = false
  let snapTimer: ReturnType<typeof setTimeout> | null = null
  let editing: { el: HTMLElement; id: string; original: string } | null = null

  const root = document.getElementById('dv-root') as HTMLElement
  const html = document.documentElement
  const post = (m: Record<string, unknown>) =>
    parent.postMessage(Object.assign({ source: 'dv-frame', frameId: FRAME }, m), '*')

  /** Document coordinates (existing hover/select/dblclick messages). */
  const docRect = (el: Element) => {
    const r = el.getBoundingClientRect()
    return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }
  }
  const byId = (id: string) =>
    typeof id === 'string' && /^[\w-]+$/.test(id)
      ? document.querySelector('[data-dv-id="' + id + '"]')
      : null
  const targetOf = (e: Event) => {
    const t = e.target as Element | null
    return t && t.closest ? t.closest('[data-dv-id]') : null
  }
  /**
   * The page's own height. Measured on the root (display: flow-root, so child
   * margins count) rather than the document, which is never shorter than the
   * iframe: a frame that grew must be able to shrink again.
   */
  const contentHeight = () =>
    Math.ceil(Math.max(root.scrollHeight, root.getBoundingClientRect().height))

  /** Pins vh units (Tailwind's compiled CSS) to the device viewport; see FrameRuntimeConfig. */
  const VH = /(-?\d*\.?\d+)[dsl]?vh\b/g
  const setViewportHeight = (h: number | null | undefined) => {
    let el = document.getElementById('dv-vh')
    if (!el) {
      el = document.createElement('style')
      el.id = 'dv-vh'
      document.head.appendChild(el)
    }
    el.textContent = ':root{--dv-vh:' + (h && h > 0 ? h / 100 + 'px' : '1vh') + '}'
  }
  const pinStyle = (s: Element) => {
    if (s.tagName !== 'STYLE' || (s.id && s.id.indexOf('dv-') === 0)) return
    const text = s.textContent || ''
    VH.lastIndex = 0
    if (!VH.test(text)) return
    s.textContent = text.replace(VH, 'calc($1 * var(--dv-vh))')
  }
  const pinAll = () => document.querySelectorAll('style').forEach(pinStyle)
  setViewportHeight(config.viewportHeight)
  pinAll()
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver((records) => {
      for (const r of records) {
        const t = r.target as Node
        const el = (t.nodeType === 1 ? t : t.parentNode) as Element | null
        if (el && el.tagName === 'STYLE') pinStyle(el)
        r.addedNodes.forEach((n) => {
          if (n.nodeType === 1) pinStyle(n as Element)
        })
      }
    }).observe(document.head, { childList: true, subtree: true, characterData: true })

  const sendBoxes = (force: boolean) => {
    const ids = new Set(tracked)
    if (selectedId) ids.add(selectedId)
    if (hoverId) ids.add(hoverId)
    const boxes: Record<string, unknown> = {}
    ids.forEach((id) => {
      const el = byId(id)
      if (!el) return void (boxes[id] = null)
      const r = el.getBoundingClientRect()
      boxes[id] = {
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
        tag: el.tagName.toLowerCase(),
      }
    })
    const json = JSON.stringify([boxes, hoverId])
    if (!force && json === lastBoxes) return
    lastBoxes = json
    post({ type: 'boxes', boxes, hoverId })
  }
  const scheduleBoxes = () => {
    if (rafPending) return
    rafPending = true
    requestAnimationFrame(() => {
      rafPending = false
      sendBoxes(false)
    })
  }

  /** Current DOM + compiled CSS (Tailwind's <style>, not the raw @theme source). */
  const sendSnapshot = () => {
    if (snapTimer) clearTimeout(snapTimer)
    snapTimer = null
    const css = Array.from(document.querySelectorAll('style'))
      .filter((s) => s.id !== 'dv-theme' && (!s.type || s.type === 'text/css'))
      .map((s) => s.textContent || '')
      .join('\n')
    const fonts = document.getElementById('dv-fonts')
    post({
      type: 'snapshot',
      html: root.innerHTML,
      css,
      fontsUrl: (fonts && fonts.getAttribute('href')) || null,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      scrollY: scrollY,
      contentHeight: contentHeight(),
    })
  }
  /** Debounced: Tailwind compiles new classes asynchronously after a DOM change. */
  const scheduleSnapshot = (delay = 600) => {
    if (snapTimer) clearTimeout(snapTimer)
    snapTimer = setTimeout(sendSnapshot, delay)
  }

  /** Inline elements that may sit inside editable text. */
  const INLINE = 'span,strong,em,b,i,u,s,a,br,small,code,mark,sub,sup,abbr,time,q,cite,kbd'
  /** Tags that are text even when empty (an emptied heading can still be typed into). */
  const TEXT_TAGS =
    /^(H[1-6]|P|SPAN|A|BUTTON|LABEL|LI|TD|TH|DT|DD|FIGCAPTION|BLOCKQUOTE|SMALL|STRONG|EM|B|I|CODE|LEGEND|CAPTION|SUMMARY|Q|CITE|TIME)$/
  /** Holds only text and inline formatting (no images, icons, blocks). */
  const isTextEditable = (el: Element) => {
    if (el === root || !root.contains(el) || el.closest('svg')) return false
    const kids = el.querySelectorAll('*')
    for (let i = 0; i < kids.length; i++) if (!kids[i]!.matches(INLINE)) return false
    return !!(el.textContent || '').trim() || TEXT_TAGS.test(el.tagName)
  }
  const finishEdit = (commit: boolean) => {
    const e = editing
    if (!e) return
    editing = null
    e.el.removeAttribute('contenteditable')
    let changed: string | null = null
    if (!commit) e.el.innerHTML = e.original
    else if (e.el.innerHTML !== e.original) changed = e.el.innerHTML
    const sel = window.getSelection && window.getSelection()
    if (sel) sel.removeAllRanges()
    post({ type: 'text-edit', elementId: e.id, html: changed })
    scheduleBoxes()
  }
  const startEdit = (id: string) => {
    if (interactive) return
    const el = byId(id) as HTMLElement | null
    if (!el || !isTextEditable(el)) return
    if (editing) {
      if (editing.el === el) return
      finishEdit(true)
    }
    editing = { el, id, original: el.innerHTML }
    // plaintext-only: typing and pasting add text, never markup.
    el.setAttribute('contenteditable', 'plaintext-only')
    window.focus()
    el.focus()
    const sel = window.getSelection && window.getSelection()
    if (sel && document.createRange) {
      const range = document.createRange()
      range.selectNodeContents(el)
      sel.removeAllRanges()
      sel.addRange(range)
    }
    post({ type: 'text-edit-start', elementId: id })
    sendBoxes(false)
  }
  const inEdit = (e: Event) => !!editing && !!e.target && editing.el.contains(e.target as Node)

  // ── Microflow interactions (keep the patterns in step with vocabulary.ts) ──
  const ACTIONS =
    /^(?:(?:toggle|show|hide|next|prev|select):[a-z][a-z0-9-]{0,31})(?: (?:toggle|show|hide|next|prev|select):[a-z][a-z0-9-]{0,31}){0,3}$/
  const NAME = /^[a-z][a-z0-9-]{0,31}$/
  const actionsOf = (el: Element) => {
    const v = el.getAttribute('data-dv-action') || ''
    return ACTIONS.test(v) ? v.split(' ').map((a) => a.split(':') as [string, string]) : []
  }
  const named = (name: string) =>
    NAME.test(name)
      ? Array.from(root.querySelectorAll('[data-dv-name="' + name + '"]'))
      : ([] as Element[])
  const itemsOf = (group: Element) => Array.from(group.children)
  /** Elements whose actions include `select:<name>`, in document order. */
  const selectTriggers = (name: string) =>
    Array.from(root.querySelectorAll('[data-dv-action]')).filter((el) =>
      actionsOf(el).some(([verb, n]) => verb === 'select' && n === name),
    )
  const activeIndex = (list: Element[]) => {
    for (let i = 0; i < list.length; i++)
      if (list[i]!.getAttribute('data-dv-state') === 'active') return i
    return -1
  }
  /** Make item `index` (wrapping) of group `name` active, and its select trigger too. */
  const activate = (name: string, index: number) => {
    const groups = named(name)
    const triggers = selectTriggers(name)
    const size = groups.length ? itemsOf(groups[0]!).length : triggers.length
    if (!size) return
    const at = ((index % size) + size) % size
    const mark = (list: Element[]) =>
      list.forEach((el, i) => el.setAttribute('data-dv-state', i === at ? 'active' : 'inactive'))
    groups.forEach((g) => mark(itemsOf(g)))
    if (triggers.length === size) mark(triggers)
    else
      triggers.forEach((t, i) => t.setAttribute('data-dv-state', i === at ? 'active' : 'inactive'))
  }
  const currentIndex = (name: string) => {
    const g = named(name)[0]
    const i = g ? activeIndex(itemsOf(g)) : activeIndex(selectTriggers(name))
    return i < 0 ? 0 : i
  }
  const setOpen = (name: string, open: boolean | null) => {
    named(name).forEach((el) => {
      const next = open === null ? el.getAttribute('data-dv-state') !== 'open' : open
      el.setAttribute('data-dv-state', next ? 'open' : 'closed')
    })
    // Triggers of a toggle say whether their target is open.
    Array.from(root.querySelectorAll('[data-dv-action]')).forEach((t) => {
      if (!actionsOf(t).some(([verb, n]) => verb === 'toggle' && n === name)) return
      const target = named(name)[0]
      if (target)
        t.setAttribute('aria-expanded', String(target.getAttribute('data-dv-state') === 'open'))
    })
  }
  const runActions = (el: Element) => {
    actionsOf(el).forEach(([verb, name]) => {
      if (verb === 'toggle') setOpen(name, null)
      else if (verb === 'show') setOpen(name, true)
      else if (verb === 'hide') setOpen(name, false)
      else if (verb === 'next') activate(name, currentIndex(name) + 1)
      else if (verb === 'prev') activate(name, currentIndex(name) - 1)
      else if (verb === 'select') activate(name, selectTriggers(name).indexOf(el))
    })
    scheduleBoxes()
  }
  /** Fill in starting states the html left out: first item active, panels closed. */
  const initStates = () => {
    const groups: Record<string, true> = {}
    const panels: Record<string, true> = {}
    Array.from(root.querySelectorAll('[data-dv-action]')).forEach((el) =>
      actionsOf(el).forEach(([verb, name]) => {
        if (verb === 'next' || verb === 'prev' || verb === 'select') groups[name] = true
        else panels[name] = true
      }),
    )
    Object.keys(groups).forEach((name) => {
      const g = named(name)[0]
      const list = g ? itemsOf(g) : selectTriggers(name)
      const i = activeIndex(list)
      const missing =
        list.some((el) => !el.hasAttribute('data-dv-state')) ||
        selectTriggers(name).some((el) => !el.hasAttribute('data-dv-state'))
      if (i < 0 || missing) activate(name, i < 0 ? 0 : i)
    })
    Object.keys(panels).forEach((name) =>
      named(name).forEach((el) => {
        if (!el.hasAttribute('data-dv-state')) el.setAttribute('data-dv-state', 'closed')
      }),
    )
  }

  // ── Dragging the selected element to another place in the page ──
  type Drop = { targetId: string; place: string; rect: Record<string, number> }
  type Drag = {
    el: Element
    pointerId: number
    x: number
    y: number
    started: boolean
    drop: Drop | null
    fits: Map<Element, boolean>
    /** For an element with a fixed spot: where it and the pointer (frame px) started. */
    free: { left: number; top: number; x: number; y: number } | null
  }
  let drag: Drag | null = null
  /** A drag ends with a click on whatever is underneath; it must not change the selection. */
  let skipClick = false
  /** Pointer travel (screen px) before a press becomes a drag. */
  const DRAG_SLOP = 4
  /** This close to a container's edge, the drop goes beside it instead of into it. */
  const EDGE = 8
  /** Would the HTML parser keep `el` inside `parentEl`? (Not a div in a paragraph or an image.) */
  const fitsIn = (parentEl: Element, el: Element) => {
    const inert = document.implementation.createHTMLDocument('')
    let node = inert.importNode(el, true)
    for (let a: Element | null = parentEl; a && a !== root; a = a.parentElement) {
      const shell = inert.importNode(a, false)
      shell.appendChild(node)
      node = shell
    }
    const markup = node.outerHTML
    inert.body.innerHTML = markup
    return inert.body.innerHTML === markup
  }
  const holdsText = (el: Element) =>
    Array.from(el.childNodes).some((n) => n.nodeType === 3 && !!(n.textContent || '').trim()) ||
    (!el.children.length && TEXT_TAGS.test(el.tagName))
  /** Where the dragged element would land for a pointer position; null when it would stay put. */
  const dropAt = (d: Drag, x: number, y: number): Drop | null => {
    const hit = document.elementFromPoint(x, y)
    let box = hit && root.contains(hit) ? hit.closest('[data-dv-id]') : null
    if (!box || d.el.contains(box)) return null
    const accepts = (el: Element) => {
      if (holdsText(el) || !el.hasAttribute('data-dv-id')) return false
      const r = el.getBoundingClientRect()
      const nearEdge =
        x - r.left < EDGE || r.right - x < EDGE || y - r.top < EDGE || r.bottom - y < EDGE
      if (nearEdge && el.parentElement !== root && !el.contains(d.el)) return false
      if (!d.fits.has(el)) d.fits.set(el, fitsIn(el, d.el))
      return d.fits.get(el)!
    }
    while (box && box !== root && !accepts(box)) box = box.parentElement
    if (!box || box === root) return null
    const inFlow = Array.from(box.children).filter((c) => {
      const r = c.getBoundingClientRect()
      const position = getComputedStyle(c).position
      return (r.width || r.height) && position !== 'absolute' && position !== 'fixed'
    })
    const distance = (c: Element) => {
      const r = c.getBoundingClientRect()
      return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
    }
    let near: Element | null = null
    for (const c of inFlow)
      if (c !== d.el && c.hasAttribute('data-dv-id') && (!near || distance(c) < distance(near)))
        near = c
    if (!near) {
      if (box.contains(d.el)) return null
      const b = box.getBoundingClientRect()
      return {
        targetId: box.getAttribute('data-dv-id')!,
        place: 'inside',
        rect: { x: b.left, y: b.top, width: b.width, height: b.height },
      }
    }
    // Side by side with a neighbour: a vertical line between columns; else a horizontal one.
    const r = near.getBoundingClientRect()
    const i = inFlow.indexOf(near)
    const beside = (c: Element | undefined) => {
      if (!c) return false
      const o = c.getBoundingClientRect()
      return (
        (o.left >= r.right - 1 || o.right <= r.left + 1) && o.top < r.bottom && r.top < o.bottom
      )
    }
    const nextEl = inFlow[i + 1]
    const prevEl = inFlow[i - 1]
    const style = getComputedStyle(box)
    const row =
      beside(nextEl) ||
      beside(prevEl) ||
      (inFlow.length === 1 &&
        style.display.indexOf('flex') >= 0 &&
        style.flexDirection.indexOf('row') === 0)
    const start = row ? x < r.left + r.width / 2 : y < r.top + r.height / 2
    // Reversed layouts (row-reverse, right-to-left): earlier on screen is later in the page.
    const other = !row || beside(nextEl) ? nextEl || prevEl : prevEl
    let reversed = false
    if (other) {
      const o = other.getBoundingClientRect()
      reversed = (other === nextEl) !== (row ? o.left > r.left : o.top > r.top)
    }
    const before = start !== reversed
    if ((before ? near.previousElementSibling : near.nextElementSibling) === d.el) return null
    return {
      targetId: near.getAttribute('data-dv-id')!,
      place: before ? 'before' : 'after',
      rect: row
        ? { x: start ? r.left : r.right, y: r.top, width: 0, height: r.height }
        : { x: r.left, y: start ? r.top : r.bottom, width: r.width, height: 0 },
    }
  }
  const setDrop = (d: Drag, drop: Drop | null) => {
    if (JSON.stringify(drop) === JSON.stringify(d.drop)) return
    d.drop = drop
    post({ type: 'element-drag', drop: drop && drop.rect })
  }
  const endDrag = (commit: boolean) => {
    const d = drag
    drag = null
    if (!d || !d.started) return
    skipClick = true
    if (d.free) {
      const style = (d.el as HTMLElement).style
      const x = parseFloat(style.left)
      const y = parseFloat(style.top)
      if (!commit) {
        style.left = d.free.left + 'px'
        style.top = d.free.top + 'px'
        scheduleBoxes()
      } else if (x !== d.free.left || y !== d.free.top)
        post({ type: 'element-place', elementId: d.el.getAttribute('data-dv-id'), x, y })
      return
    }
    const drop = d.drop
    setDrop(d, null)
    if (commit && drop)
      post({
        type: 'element-move',
        elementId: d.el.getAttribute('data-dv-id'),
        targetId: drop.targetId,
        place: drop.place,
      })
  }

  const setHover = (id: string | null, el: Element | null) => {
    if (id === hoverId) return
    hoverId = id
    post({ type: 'hover', elementId: id, rect: el ? docRect(el) : null })
    sendBoxes(false)
  }

  const setMode = (value: boolean) => {
    if (value) {
      finishEdit(true)
      endDrag(false)
    }
    interactive = value
    html.classList.toggle('dv-select', !interactive)
    if (interactive) setHover(null, null)
  }
  setMode(interactive)

  document.addEventListener(
    'pointerdown',
    (e) => {
      skipClick = false
      drag = null
      if (interactive || editing || !movable || !selectedId || e.button !== 0) return
      const el = byId(selectedId)
      if (!el || el.parentElement === root || !el.contains(e.target as Node)) return
      const style = (el as HTMLElement).style
      const fixed = style.position === 'absolute' && /px$/.test(style.left) && /px$/.test(style.top)
      drag = {
        el,
        pointerId: e.pointerId,
        x: e.screenX,
        y: e.screenY,
        started: false,
        drop: null,
        fits: new Map(),
        free: fixed
          ? {
              left: parseFloat(style.left),
              top: parseFloat(style.top),
              x: e.clientX,
              y: e.clientY,
            }
          : null,
      }
    },
    true,
  )
  document.addEventListener('pointermove', (e) => {
    const d = drag
    if (!d) return
    // Released where we couldn't see it.
    if (!e.buttons) return endDrag(false)
    if (!d.started) {
      if (Math.hypot(e.screenX - d.x, e.screenY - d.y) < DRAG_SLOP) return
      d.started = true
      setHover(null, null)
      // Keep getting moves (and the release) outside the frame.
      try {
        html.setPointerCapture(d.pointerId)
      } catch {
        // The pointer is already gone; the next move or release ends the drag.
      }
    }
    if (d.free) {
      const style = (d.el as HTMLElement).style
      style.left = Math.round(d.free.left + e.clientX - d.free.x) + 'px'
      style.top = Math.round(d.free.top + e.clientY - d.free.y) + 'px'
      return scheduleBoxes()
    }
    setDrop(d, dropAt(d, e.clientX, e.clientY))
  })
  document.addEventListener('pointerup', () => endDrag(true))
  document.addEventListener('pointercancel', () => endDrag(false))
  document.addEventListener('mousemove', (e) => {
    if (interactive || (drag && drag.started)) return
    const el = targetOf(e)
    setHover(el ? el.getAttribute('data-dv-id') : null, el)
  })
  document.addEventListener('mouseleave', () => setHover(null, null))
  html.addEventListener('mouseleave', () => setHover(null, null))
  // In select mode, don't let a press focus inputs or start a text selection.
  document.addEventListener(
    'mousedown',
    (e) => {
      if (interactive) return void post({ type: 'activate' })
      if (inEdit(e)) return
      // A press outside the text being edited commits it (focus doesn't move, see below).
      if (editing) finishEdit(true)
      e.preventDefault()
    },
    true,
  )
  document.addEventListener(
    'click',
    (e) => {
      if (interactive || inEdit(e)) return
      e.preventDefault()
      e.stopPropagation()
      if (skipClick) return void (skipClick = false)
      const el = targetOf(e)
      post({
        type: 'select',
        elementId: el ? el.getAttribute('data-dv-id') : null,
        rect: el ? docRect(el) : null,
        shift: e.shiftKey,
      })
    },
    true,
  )
  // Prototype mode: run microflow interactions.
  document.addEventListener('click', (e) => {
    if (!interactive) return
    const t = e.target as Element | null
    const el = t && t.closest ? t.closest('[data-dv-action]') : null
    if (!el || !root.contains(el) || !actionsOf(el).length) return
    e.preventDefault()
    runActions(el)
  })
  document.addEventListener(
    'dblclick',
    (e) => {
      if (interactive || inEdit(e)) return
      e.preventDefault()
      const el = targetOf(e)
      if (el)
        post({ type: 'dblclick', elementId: el.getAttribute('data-dv-id'), rect: docRect(el) })
    },
    true,
  )
  // Right-click: the app's canvas menu, not the browser's. Prototype mode keeps the page's own.
  document.addEventListener(
    'contextmenu',
    (e) => {
      if (interactive) return
      e.preventDefault()
      const el = targetOf(e)
      post({
        type: 'contextmenu',
        elementId: el ? el.getAttribute('data-dv-id') : null,
        rect: el ? docRect(el) : null,
        clientX: e.clientX,
        clientY: e.clientY,
        shiftKey: e.shiftKey,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
      })
    },
    true,
  )
  document.addEventListener('submit', (e) => e.preventDefault(), true)
  // Focus leaving the text (another app control, another window) commits it.
  document.addEventListener(
    'focusout',
    (e) => {
      if (editing && e.target === editing.el) finishEdit(true)
    },
    true,
  )
  document.addEventListener('input', () => editing && scheduleBoxes(), true)
  // The app's own paste listener can't see a paste that happens in here.
  document.addEventListener(
    'paste',
    (e) => {
      const t = e.target as HTMLElement
      if (editing || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
        return
      const files = Array.from(e.clipboardData?.files ?? [])
      post({ type: 'paste', image: files.find((f) => f.type.startsWith('image/')) ?? null })
    },
    true,
  )
  document.addEventListener(
    'keydown',
    (e) => {
      // Editing text: Enter commits, Escape cancels, every other key types.
      if (editing) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          finishEdit(true)
        } else if (e.key === 'Escape') {
          e.preventDefault()
          finishEdit(false)
        }
        return
      }
      if (drag && drag.started && e.key === 'Escape') {
        e.preventDefault()
        return endDrag(false)
      }
      // Prototype mode: the page gets its keys, except Escape and app chords.
      if (interactive && e.key !== 'Escape' && !e.metaKey && !e.ctrlKey) return
      // Select mode: space (pan) and arrows must not scroll the frame.
      if (!interactive && (e.key === ' ' || e.key.startsWith('Arrow'))) e.preventDefault()
      post({
        type: 'keydown',
        key: e.key,
        code: e.code,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        repeat: e.repeat,
      })
    },
    true,
  )
  window.addEventListener(
    'wheel',
    (e) => {
      // Prototype mode scrolls the page itself, unless there is nothing to scroll
      // (a small microflow): then the canvas pans as usual.
      const scrollable = html.scrollHeight > innerHeight + 1 || html.scrollWidth > innerWidth + 1
      if (interactive && scrollable && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      post({
        type: 'wheel',
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        clientX: e.clientX,
        clientY: e.clientY,
      })
    },
    { passive: false },
  )
  window.addEventListener(
    'scroll',
    () => {
      scheduleBoxes()
      scheduleSnapshot(1000)
    },
    { passive: true },
  )
  window.addEventListener('resize', scheduleBoxes)
  // Images and fonts finishing late move things around.
  document.addEventListener('load', scheduleBoxes, true)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleBoxes)

  window.addEventListener('message', (e) => {
    const m = e.data
    if (!m || m.target !== 'dv-frame') return
    if (m.type === 'set-html') {
      // New html from outside (e.g. the AI) wins over a half-typed edit.
      if (editing) finishEdit(false)
      endDrag(false)
      const t = document.createElement('template')
      t.innerHTML = String(m.html)
      // Interaction states belong to the runtime: keep them across an html update
      // unless the new html sets them itself (the same html often arrives again
      // just after load, and must not undo a click).
      const kept: Record<string, string> = {}
      Array.from(root.querySelectorAll('[data-dv-id][data-dv-state]')).forEach((el) => {
        kept[el.getAttribute('data-dv-id')!] = el.getAttribute('data-dv-state')!
      })
      Array.from(t.content.querySelectorAll('[data-dv-id][data-dv-state]')).forEach((el) => {
        delete kept[el.getAttribute('data-dv-id')!]
      })
      morph(root, t.content)
      Object.keys(kept).forEach((id) => {
        const el = byId(id)
        if (el && !el.hasAttribute('data-dv-state')) el.setAttribute('data-dv-state', kept[id]!)
      })
      initStates()
      if (hoverId && !byId(hoverId)) setHover(null, null)
      scheduleSnapshot()
      requestAnimationFrame(() => {
        post({ type: 'resize', contentHeight: contentHeight() })
        sendBoxes(false)
      })
    } else if (m.type === 'set-theme') {
      const theme = document.getElementById('dv-theme')
      if (theme) theme.textContent = m.css
      const fonts = document.getElementById('dv-fonts') as HTMLLinkElement | null
      if (fonts && m.fontsUrl && fonts.getAttribute('href') !== m.fontsUrl) fonts.href = m.fontsUrl
      scheduleBoxes()
      scheduleSnapshot()
    } else if (m.type === 'set-viewport-height') {
      setViewportHeight(typeof m.height === 'number' ? m.height : null)
      requestAnimationFrame(() => post({ type: 'resize', contentHeight: contentHeight() }))
    } else if (m.type === 'set-interactive') {
      setMode(!!m.interactive)
    } else if (m.type === 'highlight') {
      selectedId = m.elementId || null
      movable = !!m.movable
      sendBoxes(true)
    } else if (m.type === 'track') {
      tracked = Array.isArray(m.elementIds) ? m.elementIds.filter(Boolean) : []
      sendBoxes(true)
    } else if (m.type === 'preview-style') {
      const el = byId(m.elementId)
      if (el) el.setAttribute('style', String(m.style))
      scheduleBoxes()
    } else if (m.type === 'scroll-to') {
      const el = byId(m.elementId)
      if (el)
        el.scrollIntoView({
          block: m.block === 'center' || m.block === 'start' ? m.block : 'nearest',
          inline: 'nearest',
          behavior: m.smooth === false ? 'auto' : 'smooth',
        })
      scheduleBoxes()
    } else if (m.type === 'edit-text') {
      startEdit(m.elementId)
    } else if (m.type === 'end-edit') {
      finishEdit(true)
    } else if (m.type === 'request-snapshot') {
      sendSnapshot()
    } else if (m.type === 'request-rect') {
      const el = byId(m.elementId)
      if (el) post({ type: 'select', elementId: m.elementId, rect: docRect(el), shift: false })
    }
  })

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      post({ type: 'resize', contentHeight: contentHeight() })
      scheduleBoxes()
    })
    ro.observe(document.body)
    ro.observe(root)
  }
  initStates()
  const ready = () => {
    post({ type: 'ready', contentHeight: contentHeight() })
    scheduleSnapshot()
  }
  if (document.readyState === 'complete') ready()
  else window.addEventListener('load', ready)
}
