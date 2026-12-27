import { act, cleanup, fireEvent, render, screen as rtl } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import type { ElementId, ScreenId } from '@shared/types'

// Iframes aren't needed to test the variants UI; a plain box stands in for a screen frame.
const frames = vi.hoisted(() => new Map<string, (m: unknown) => void>())
vi.mock('../screens/ScreenFrame', () => ({
  ScreenFrame: (p: {
    frameId: string
    html: string
    highlightId?: string | null
    scrollToId?: string | null
    height?: number
    streaming?: boolean
    onMessage?: (m: unknown) => void
  }) => {
    if (p.onMessage) frames.set(p.frameId, p.onMessage)
    return (
      <div
        data-testid="frame"
        data-frame={p.frameId}
        data-highlight={p.highlightId ?? ''}
        data-scroll-to={p.scrollToId ?? ''}
        data-height={p.height ?? ''}
        data-streaming={p.streaming ? 'yes' : 'no'}
      >
        {p.html.replace(/<[^>]+>/g, ' ')}
      </div>
    )
  },
}))
// No AI in these tests; generation calls that would run AI are spied on.
vi.mock('../../state/ai-runner', () => ({ runAI: vi.fn(async () => '') }))

const { useProject } = await import('../../state/project-store')
const { useUI } = await import('../../state/ui-store')
const { useVariantUI } = await import('./variant-ui')
const { VariantsLayer } = await import('./VariantsLayer')
const { VariantGroupNodes } = await import('./VariantGroupNodes')
const { SelectionToolbar } = await import('../canvas/SelectionToolbar')
const { showGroup } = await import('./actions')
const heightsStore = await import('../screens/frame-heights')
const generation = await import('../../state/generation')

const BASE = normalizeScreenHtml(
  `<main><section><h1>Hello</h1><button>Start</button></section><footer>f</footer></main>`,
)
const idOf = (tag: string) =>
  new DOMParser()
    .parseFromString(`<body>${BASE}</body>`, 'text/html')
    .querySelector(tag)!
    .getAttribute('data-dv-id') as ElementId

/** A screen with a current version and an open element group with 3 ready options. */
function setup(scope: 'element' | 'screen' = 'element') {
  const st = useProject.getState()
  st.newProject('UI')
  const screenId = st.addScreen({ name: 'Landing' })
  const baseId = st.commitVariant(screenId, {
    label: 'Base',
    html: BASE,
    source: { kind: 'manual' },
  })
  const btn = idOf('button')
  const { groupId, variantIds } = st.startVariantGroup({
    screenId,
    scope: scope === 'element' ? { kind: 'element', elementId: btn } : { kind: 'screen' },
    prompt: 'rounder',
    count: 3,
    source: () =>
      scope === 'element'
        ? { kind: 'element', prompt: 'rounder', parentVariantId: baseId, elementId: btn }
        : { kind: 'generate', prompt: 'rounder' },
  })
  variantIds.forEach((id, i) =>
    st.updateVariant(screenId, id, {
      status: 'ready',
      label: `Option ${i + 1}`,
      html: BASE.replace('>Start<', `>Start ${i + 1}<`),
    }),
  )
  st.setGroupStatus(screenId, groupId, 'open')
  return { screenId, baseId, groupId, variantIds, btn }
}
const scr = (id: ScreenId) => useProject.getState().project!.screens.find((s) => s.id === id)!
const press = (code: string, key = code) => act(() => void fireEvent.keyDown(window, { code, key }))

beforeEach(() => {
  frames.clear()
  heightsStore.clearContentHeights()
  useProject.getState().close()
  useUI.setState({ selectedScreenIds: [], selectedElement: null })
  useVariantUI.setState({ slots: {}, compare: null })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('keyboard', () => {
  it('number keys pick option A, B, C of the active group', () => {
    const { screenId, groupId, variantIds } = setup()
    render(<VariantsLayer />)
    press('Digit2', '2')
    const s = scr(screenId)
    expect(s.currentVariantId).toBe(variantIds[1])
    expect(s.variantGroups.find((g) => g.id === groupId)!.status).toBe('resolved')
  })

  it('arrows flip through original and options, Enter uses the one shown', () => {
    const { screenId, groupId, variantIds } = setup()
    render(<VariantsLayer />)
    // element groups start on option A
    press('ArrowRight')
    expect(useVariantUI.getState().slots[groupId]).toBe(2)
    press('ArrowLeft')
    press('ArrowLeft')
    expect(useVariantUI.getState().slots[groupId]).toBe(0)
    press('ArrowLeft')
    expect(useVariantUI.getState().slots[groupId]).toBe(3)
    press('Enter')
    expect(scr(screenId).currentVariantId).toBe(variantIds[2])
  })

  it('arrows flip options instead of nudging the selected screen', async () => {
    const { useShortcuts } = await import('../../app/useShortcuts')
    const { screenId, groupId } = setup()
    useUI.setState({ route: { name: 'project' } })
    useUI.getState().selectScreens([screenId])
    const x = scr(screenId).frame.x
    function Shortcuts() {
      useShortcuts()
      return null
    }
    render(
      <>
        <Shortcuts />
        <VariantsLayer />
      </>,
    )
    press('ArrowRight')
    expect(useVariantUI.getState().slots[groupId]).toBe(2)
    expect(scr(screenId).frame.x).toBe(x)
  })

  it('keys pressed inside a variant frame still work', () => {
    const { screenId, groupId, variantIds } = setup()
    const s = scr(screenId)
    render(
      <>
        <VariantsLayer />
        <VariantGroupNodes
          screen={s}
          group={s.variantGroups.find((g) => g.id === groupId)!}
          zoom={1}
          onWheel={() => {}}
        />
      </>,
    )
    const send = frames.get(`${screenId}:${groupId}:flip`)!
    act(() =>
      send({
        source: 'dv-frame',
        frameId: `${screenId}:${groupId}:flip`,
        type: 'keydown',
        key: '3',
        code: 'Digit3',
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        repeat: false,
      }),
    )
    expect(scr(screenId).currentVariantId).toBe(variantIds[2])
  })

  it('ignores keys while typing', () => {
    const { screenId, baseId } = setup()
    render(
      <>
        <VariantsLayer />
        <input data-testid="field" />
      </>,
    )
    fireEvent.keyDown(rtl.getByTestId('field'), { code: 'Digit1', key: '1' })
    expect(scr(screenId).currentVariantId).toBe(baseId)
  })
})

describe('tray and compare', () => {
  it('shows the active group in the tray and opens compare with the current version first', () => {
    const { screenId, baseId, variantIds } = setup()
    render(<VariantsLayer />)
    expect(rtl.getAllByTestId('tray-thumb')).toHaveLength(3)
    fireEvent.click(rtl.getByTitle('Compare'))
    const c = useVariantUI.getState().compare!
    expect(c.variantIds).toEqual([baseId, ...variantIds])
    expect(rtl.getByTestId('compare-view')).toBeTruthy()
    expect(rtl.getByText('Current')).toBeTruthy()
    // number keys pick columns, skipping the current version
    press('Digit3', '3')
    expect(scr(screenId).currentVariantId).toBe(variantIds[2])
    expect(useVariantUI.getState().compare).toBeNull()
  })

  it('closes compare with Escape', () => {
    setup()
    render(<VariantsLayer />)
    fireEvent.click(rtl.getByTitle('Compare'))
    press('Escape')
    expect(rtl.queryByTestId('compare-view')).toBeNull()
  })
})

describe('saving several options as frames', () => {
  const tick = (letter: string) =>
    fireEvent.click(rtl.getByRole('checkbox', { name: `Choose ${letter}` }))
  const htmlOf = (id: ScreenId) =>
    scr(id).variants.find((v) => v.id === scr(id).currentVariantId)!.html

  it.each(['screen', 'element'] as const)('saves only the ticked %s options', (scope) => {
    const { screenId, baseId, groupId } = setup(scope)
    render(<VariantsLayer />)
    tick('A')
    tick('C')
    fireEvent.click(rtl.getByRole('button', { name: 'Save 2 as frames' }))
    const screens = useProject.getState().project!.screens
    expect(screens.map((s) => s.name)).toEqual(['Landing', 'Landing A', 'Landing C'])
    expect(scr(screenId).currentVariantId).toBe(baseId)
    expect(htmlOf(screens[1]!.id)).toContain('Start 1')
    expect(htmlOf(screens[2]!.id)).toContain('Start 3')
    expect(scr(screenId).variantGroups.find((g) => g.id === groupId)!.status).toBe('resolved')
    expect(rtl.queryByTestId('variant-tray')).toBeNull()
  })

  it('Enter saves the ticked options too', () => {
    setup()
    render(<VariantsLayer />)
    tick('B')
    tick('C')
    press('Enter')
    expect(useProject.getState().project!.screens).toHaveLength(3)
  })

  it('applies a single ticked option to the original screen', () => {
    const { screenId, variantIds } = setup('screen')
    render(<VariantsLayer />)
    tick('B')
    fireEvent.click(rtl.getByRole('button', { name: 'Confirm variant' }))
    expect(scr(screenId).currentVariantId).toBe(variantIds[1])
    expect(useProject.getState().project!.screens).toHaveLength(1)
  })
})

describe('going back to a set of variants', () => {
  const reopen = (name: RegExp) => {
    fireEvent.click(rtl.getByTestId('earlier-variants'), { detail: 0 })
    fireEvent.click(rtl.getByRole('menuitem', { name }))
  }
  const ui = (
    <>
      <SelectionToolbar viewport={{ x: 0, y: 0, zoom: 1 }} />
      <VariantsLayer />
    </>
  )

  it('reopens a cancelled set from the toolbar without changing the design', () => {
    const { screenId, baseId } = setup()
    useUI.getState().selectScreens([screenId])
    render(ui)
    expect(rtl.queryByTestId('earlier-variants')).toBeNull()
    fireEvent.click(rtl.getByRole('button', { name: 'Cancel' }))
    expect(rtl.queryByTestId('variant-tray')).toBeNull()

    reopen(/rounder/)
    expect(rtl.getAllByTestId('tray-thumb')).toHaveLength(3)
    // The original is on show, not an option.
    expect(rtl.getByTestId('variant-tray').textContent).toContain('3 options')
    expect(scr(screenId).currentVariantId).toBe(baseId)
  })

  it('reopens a confirmed set to pick a different option', () => {
    const { screenId, variantIds } = setup('screen')
    useUI.getState().selectScreens([screenId])
    render(ui)
    press('Digit1', '1')
    reopen(/rounder/)
    expect(scr(screenId).currentVariantId).toBe(variantIds[0])
    fireEvent.click(rtl.getAllByTestId('tray-thumb')[1]!)
    fireEvent.click(rtl.getByRole('button', { name: 'Confirm variant' }))
    expect(scr(screenId).currentVariantId).toBe(variantIds[1])
  })

  it('goes back to an earlier set after a new one, but never stops one being made', () => {
    const { screenId, groupId } = setup('screen')
    const st = useProject.getState()
    const next = st.startVariantGroup({
      screenId,
      scope: { kind: 'screen' },
      prompt: 'bolder',
      count: 1,
      source: () => ({ kind: 'generate', prompt: 'bolder' }),
    })
    const status = (id: string) => scr(screenId).variantGroups.find((g) => g.id === id)!.status
    showGroup(screenId, groupId)
    expect(status(next.groupId)).toBe('generating')

    st.updateVariant(screenId, next.variantIds[0]!, { status: 'ready', html: BASE })
    st.setGroupStatus(screenId, next.groupId, 'open')
    render(ui)
    reopen(/rounder/)
    expect(status(groupId)).toBe('open')
    expect(rtl.getAllByTestId('tray-thumb')).toHaveLength(3)
    reopen(/bolder/)
    expect(rtl.getAllByTestId('tray-thumb')).toHaveLength(1)
  })

  it('leaves arrows and Enter to an open menu', () => {
    const { groupId } = setup()
    render(
      <>
        <VariantsLayer />
        <div role="menu" data-testid="menu" />
      </>,
    )
    fireEvent.keyDown(rtl.getByTestId('menu'), { key: 'ArrowRight', code: 'ArrowRight' })
    expect(useVariantUI.getState().slots[groupId]).toBeUndefined()
  })
})

describe('Figma layout', () => {
  it('the pick bar keeps or extends the option shown', () => {
    const spy = vi.spyOn(generation, 'moreLikeThis').mockResolvedValue(null)
    const { screenId, variantIds } = setup()
    render(<VariantsLayer />)
    expect(rtl.getByTestId('variant-tray').textContent).toContain('1 of 3')
    fireEvent.click(rtl.getByRole('button', { name: /More like A/ }))
    expect(spy).toHaveBeenCalledWith(screenId, variantIds[0])
    fireEvent.click(rtl.getByRole('button', { name: 'Confirm variant' }))
    expect(scr(screenId).currentVariantId).toBe(variantIds[0])
  })

  it('compare: arrows move the focus, Enter uses it, Mobile re-renders at phone size', () => {
    const { screenId, variantIds } = setup()
    render(<VariantsLayer />)
    fireEvent.click(rtl.getByTitle('Compare'))
    fireEvent.click(rtl.getByRole('radio', { name: /Mobile/ }))
    expect(useVariantUI.getState().compare!.device).toBe('mobile')
    expect(
      rtl.getAllByTestId('frame').some((f) => f.getAttribute('data-frame')!.endsWith(':cmp:390')),
    ).toBe(true)
    press('ArrowRight')
    press('ArrowRight')
    expect(useVariantUI.getState().compare!.focus).toBe(1)
    press('Enter')
    expect(scr(screenId).currentVariantId).toBe(variantIds[1])
  })

  it('compare: keep all as pages turns each option into its own screen', () => {
    const { screenId } = setup('screen')
    render(<VariantsLayer />)
    fireEvent.click(rtl.getByTitle('Compare'))
    fireEvent.click(rtl.getByRole('button', { name: /Keep all as pages/ }))
    const names = useProject.getState().project!.screens.map((s) => s.name)
    expect(names).toEqual(['Landing', 'Landing A', 'Landing B', 'Landing C'])
    expect(scr(screenId).variantGroups[0]!.status).toBe('resolved')
  })
})

describe('mix dialog', () => {
  it("swaps a section for another option's and creates the mix, keeping keys inside", async () => {
    const { screenId } = setup('screen')
    const st = useProject.getState()
    const g = scr(screenId).variantGroups[0]!
    const pages = ['Alpha', 'Beta', 'Gamma'].map((n) =>
      normalizeScreenHtml(
        `<main><section><h1>${n} hero</h1></section><section><h2>${n} pricing</h2></section></main>`,
      ),
    )
    g.variantIds.forEach((v, i) => st.updateVariant(screenId, v, { html: pages[i]! }))
    const { useShortcuts } = await import('../../app/useShortcuts')
    useUI.setState({ route: { name: 'project' } })
    useUI.getState().selectScreens([screenId])
    function Shortcuts() {
      useShortcuts()
      return null
    }
    render(
      <>
        <Shortcuts />
        <VariantsLayer />
      </>,
    )
    fireEvent.click(rtl.getByTitle('Build a page from sections of these options'))
    const dialog = rtl.getByTestId('mix-dialog')
    // Delete inside the dialog must not reach the canvas shortcuts
    const screensBefore = useProject.getState().project!.screens.length
    fireEvent.keyDown(rtl.getByRole('combobox', { name: 'Section 1' }), {
      key: 'Delete',
      code: 'Delete',
    })
    void dialog
    expect(useProject.getState().project!.screens.length).toBe(screensBefore)
    const second = rtl.getByRole('combobox', { name: 'Section 2' }) as HTMLSelectElement
    const betaPricing = Array.from(second.options).find((o) => o.text === 'B · Beta pricing')!
    fireEvent.change(second, { target: { value: betaPricing.value } })
    fireEvent.click(rtl.getByRole('button', { name: /Create mix/ }))
    const cur = scr(screenId).variants.find((v) => v.id === scr(screenId).currentVariantId)!
    expect(cur.html).toContain('Alpha hero')
    expect(cur.html).toContain('Beta pricing')
    expect(cur.label).toBe('Mix of A + B')
    expect(rtl.queryByTestId('mix-dialog')).toBeNull()
  })
})

describe('remix dialog', () => {
  it('needs two options, then asks for new ones from what was liked', () => {
    const spy = vi.spyOn(generation, 'remixVariants').mockResolvedValue(null)
    const { screenId, groupId, variantIds } = setup('screen')
    render(<VariantsLayer />)
    fireEvent.click(rtl.getByRole('button', { name: 'Remix' }))
    const create = rtl.getByRole('button', { name: 'Create remixes' }) as HTMLButtonElement
    fireEvent.click(rtl.getByRole('button', { name: 'Hero from A' }))
    expect(create.disabled).toBe(true)
    // Number keys must not pick an option behind the dialog.
    press('Digit2', '2')
    expect(scr(screenId).variantGroups[0]!.status).toBe('open')
    fireEvent.change(rtl.getByRole('textbox', { name: 'What you like about C' }), {
      target: { value: 'the button' },
    })
    fireEvent.click(create)
    expect(spy).toHaveBeenCalledWith(screenId, groupId, [
      { variantId: variantIds[0], keep: 'Hero' },
      { variantId: variantIds[2], keep: 'the button' },
    ])
    expect(rtl.queryByTestId('remix-dialog')).toBeNull()
  })
})

describe('pages longer than the viewport', () => {
  it('opens tray thumbnails at the new sections of an extended page', () => {
    const { screenId, groupId, variantIds } = setup('screen')
    const added = normalizeScreenHtml(
      BASE.replace('<footer', '<section><h2>Pricing</h2></section><footer'),
      { previous: BASE },
    )
    variantIds.forEach((id) => useProject.getState().updateVariant(screenId, id, { html: added }))
    useUI.setState({ selectedScreenIds: [screenId] })
    render(<VariantsLayer />)
    const newId = new DOMParser()
      .parseFromString(`<body>${added}</body>`, 'text/html')
      .querySelector('h2')!
      .closest('section')!
      .getAttribute('data-dv-id')
    const thumbs = rtl
      .getAllByTestId('frame')
      .filter((f) => f.getAttribute('data-frame')!.endsWith(':tray'))
    expect(thumbs).toHaveLength(3)
    expect(thumbs[0]!.getAttribute('data-scroll-to')).toBe(newId)
    void groupId
  })
})
