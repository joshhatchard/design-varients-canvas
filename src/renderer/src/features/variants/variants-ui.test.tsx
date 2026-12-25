import { act, cleanup, fireEvent, render, screen as rtl } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeScreenHtml } from '@shared/html/element-ids'
import type { ElementId, ScreenId, VariantGroupId, VariantId } from '@shared/types'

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
const heightsStore = await import('../screens/frame-heights')
const { GROUP_GAP } = await import('../canvas/layout')
const { InspectPanel } = await import('./InspectPanel')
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

describe('flip in place and the strip', () => {
  it('marks options that are still streaming', () => {
    const { screenId, groupId, variantIds } = setup()
    useProject.getState().updateVariant(screenId, variantIds[0]!, { status: 'streaming' })
    const s = scr(screenId)
    render(
      <VariantGroupNodes
        screen={s}
        group={s.variantGroups.find((g) => g.id === groupId)!}
        zoom={1}
        onWheel={() => {}}
      />,
    )
    const card = rtl.getAllByTestId('variant-card')[0]!
    expect(card.querySelector('[data-testid="frame"]')!.getAttribute('data-streaming')).toBe('yes')
  })

  it('draws the flipped option over the screen with the element outlined', () => {
    const { screenId, groupId, btn } = setup()
    const s = scr(screenId)
    render(
      <VariantGroupNodes
        screen={s}
        group={s.variantGroups.find((g) => g.id === groupId)!}
        zoom={1}
        onWheel={() => {}}
      />,
    )
    const flip = rtl.getByTestId('variant-flip')
    expect(flip.textContent).toContain('Start 1')
    expect(flip.querySelector('[data-testid="frame"]')!.getAttribute('data-highlight')).toBe(btn)
    expect(rtl.getAllByTestId('variant-card')).toHaveLength(3)
    expect(flip.querySelector('[data-testid="frame"]')!.getAttribute('data-streaming')).toBe('no')
    fireEvent.click(rtl.getByRole('button', { name: 'Original' }))
    expect(rtl.queryByTestId('variant-flip')).toBeNull()
  })

  it('page groups start on the original and pick from the strip', () => {
    const { screenId, groupId, variantIds } = setup('screen')
    const s = scr(screenId)
    render(
      <VariantGroupNodes
        screen={s}
        group={s.variantGroups.find((g) => g.id === groupId)!}
        zoom={1}
        onWheel={() => {}}
      />,
    )
    expect(rtl.queryByTestId('variant-flip')).toBeNull()
    fireEvent.click(rtl.getAllByRole('button', { name: /Pick/ })[2]!)
    expect(scr(screenId).currentVariantId).toBe(variantIds[2])
  })

  it('more like this starts a sibling group for that option', () => {
    const spy = vi.spyOn(generation, 'moreLikeThis').mockResolvedValue(null)
    const { screenId, groupId, variantIds } = setup()
    const s = scr(screenId)
    render(
      <VariantGroupNodes
        screen={s}
        group={s.variantGroups.find((g) => g.id === groupId)!}
        zoom={1}
        onWheel={() => {}}
      />,
    )
    fireEvent.click(rtl.getAllByRole('button', { name: 'More like this' })[1]!)
    expect(spy).toHaveBeenCalledWith(screenId, variantIds[1])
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

describe('inspect panel', () => {
  it('offers element and section variants for a selected element', () => {
    const spy = vi.spyOn(generation, 'generateElementVariants').mockResolvedValue(null)
    const { screenId, baseId, btn } = setup()
    useUI.getState().selectElement({ screenId, variantId: baseId as VariantId, elementId: btn })
    render(<InspectPanel />)
    fireEvent.click(rtl.getByRole('button', { name: /Vary section/ }))
    expect(spy).toHaveBeenCalledWith(screenId, idOf('section'), '')
    fireEvent.click(rtl.getByRole('button', { name: /Vary element/ }))
    expect(spy).toHaveBeenLastCalledWith(screenId, btn, '')
    expect(rtl.getByText(/3 variants per request/)).toBeTruthy()
  })

  it('lists history and restores an earlier version', () => {
    const { screenId, groupId, variantIds, baseId } = setup()
    generation.applyVariant(screenId, groupId as VariantGroupId, variantIds[0]!)
    useUI.getState().selectScreens([screenId])
    render(<InspectPanel />)
    expect(rtl.getByTestId('history').textContent).toContain('Picked')
    const baseRow = rtl.getAllByTestId('history-row').find((r) => r.textContent?.includes('Base'))!
    fireEvent.click(baseRow.querySelector('button:last-child')!)
    expect(scr(screenId).currentVariantId).toBe(baseId)
  })
})

describe('Figma layout', () => {
  it('shows element options as cropped previews beside the screen, joined by lines', () => {
    const { screenId, groupId, variantIds, btn } = setup()
    const s = scr(screenId)
    render(
      <VariantGroupNodes
        screen={s}
        group={s.variantGroups.find((g) => g.id === groupId)!}
        zoom={1}
        onWheel={() => {}}
      />,
    )
    expect(rtl.getByTestId('element-connectors').querySelectorAll('path')).toHaveLength(3)
    const crops = rtl.getAllByTestId('element-crop')
    expect(crops).toHaveLength(3)
    // hidden until the frame reports where the element is, then shifted so it sits at the top
    expect(crops[0]!.style.opacity).toBe('0')
    act(() =>
      frames.get(`${screenId}:${variantIds[0]}:crop`)!({
        source: 'dv-frame',
        frameId: `${screenId}:${variantIds[0]}:crop`,
        type: 'boxes',
        boxes: { [btn]: { x: 0, y: 320, width: 200, height: 48, tag: 'button' } },
        hoverId: null,
      }),
    )
    const crop = rtl.getAllByTestId('element-crop')[0]!
    expect(crop.style.transform).toBe('translateY(-320px)')
    expect(crop.style.opacity).toBe('1')
    expect(rtl.getAllByRole('button', { name: /Accept/ })).toHaveLength(3)
  })

  it('regenerates one element option on its own', () => {
    const spy = vi.spyOn(generation, 'retryVariant').mockResolvedValue(true)
    const { screenId, groupId, variantIds } = setup()
    const s = scr(screenId)
    render(
      <VariantGroupNodes
        screen={s}
        group={s.variantGroups.find((g) => g.id === groupId)!}
        zoom={1}
        onWheel={() => {}}
      />,
    )
    fireEvent.click(rtl.getAllByRole('button', { name: 'Make this option again' })[2]!)
    expect(spy).toHaveBeenCalledWith(screenId, groupId, variantIds[2])
  })

  it('the pick bar keeps or extends the option shown', () => {
    const spy = vi.spyOn(generation, 'moreLikeThis').mockResolvedValue(null)
    const { screenId, variantIds } = setup()
    render(<VariantsLayer />)
    expect(rtl.getByTestId('variant-tray').textContent).toContain('1 of 3')
    fireEvent.click(rtl.getByRole('button', { name: /More like A/ }))
    expect(spy).toHaveBeenCalledWith(screenId, variantIds[0])
    fireEvent.click(rtl.getByRole('button', { name: /Keep A/ }))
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

describe('what differs, and stream stages', () => {
  it('labels page options with what sets them apart, and streaming ones with their stage', () => {
    const { screenId, groupId, variantIds } = setup('screen')
    const st = useProject.getState()
    st.updateVariant(screenId, variantIds[0]!, {
      html: normalizeScreenHtml(
        '<main><section class="grid grid-cols-2"><h1>A</h1><img src="x"></section></main>',
      ),
    })
    st.updateVariant(screenId, variantIds[1]!, {
      html: normalizeScreenHtml('<main><section class="text-center"><h1>B</h1></section></main>'),
    })
    st.updateVariant(screenId, variantIds[2]!, {
      status: 'streaming',
      html: '<main>' + 'x'.repeat(2000),
    })
    const s = scr(screenId)
    render(
      <VariantGroupNodes
        screen={s}
        group={s.variantGroups.find((g) => g.id === groupId)!}
        zoom={1}
        onWheel={() => {}}
      />,
    )
    const diffs = rtl.getAllByTestId('variant-diff').map((d) => d.textContent)
    expect(diffs).toEqual(['split layout · imagery', 'centred · no imagery'])
    expect(rtl.getByTestId('stream-stage').textContent).toBe('Writing copy25%')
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

describe('pages longer than the viewport', () => {
  it('grows the screen, the options and the flip view to the whole page, and keeps the row below', () => {
    const { screenId, groupId, baseId, variantIds } = setup('screen')
    const s = scr(screenId)
    const { width, height, y } = s.frame
    const group = s.variantGroups.find((g) => g.id === groupId)!
    const view = render(<VariantGroupNodes screen={s} group={group} zoom={1} onWheel={() => {}} />)
    const cardTop = () => parseFloat(rtl.getAllByTestId('variant-card')[0]!.style.top)
    expect(cardTop()).toBe(y + height + GROUP_GAP)

    // The current page and option A report pages taller than the device.
    act(() => {
      heightsStore.setContentHeight(heightsStore.contentKey(baseId, width), height + 900)
      heightsStore.setContentHeight(heightsStore.contentKey(variantIds[0]!, width), height + 1500)
    })
    expect(cardTop()).toBe(y + height + 900 + GROUP_GAP)
    const cards = rtl.getAllByTestId('variant-card')
    expect(cards[0]!.querySelector('[data-testid="frame"]')!.getAttribute('data-height')).toBe(
      String(height + 1500),
    )
    // Options that haven't reported keep the device height.
    expect(cards[1]!.querySelector('[data-testid="frame"]')!.getAttribute('data-height')).toBe(
      String(height),
    )

    fireEvent.click(rtl.getAllByRole('button', { name: 'A' })[0]!)
    expect(parseFloat(rtl.getByTestId('variant-flip').style.height)).toBe(height + 1500)
    view.unmount()
  })

  it('keeps the row in place and the labels clear of the page at any zoom', () => {
    const { screenId, groupId } = setup('screen')
    const s = scr(screenId)
    const group = s.variantGroups.find((g) => g.id === groupId)!
    const bottom = s.frame.y + s.frame.height
    const view = render(<VariantGroupNodes screen={s} group={group} zoom={1} onWheel={() => {}} />)
    const top1 = rtl.getAllByTestId('variant-card')[0]!.style.top
    view.rerender(<VariantGroupNodes screen={s} group={group} zoom={0.18} onWheel={() => {}} />)
    // Zooming doesn't move the options, so the pointer stays on the same spot.
    expect(rtl.getAllByTestId('variant-card')[0]!.style.top).toBe(top1)
    // The header still sits below the page.
    expect(parseFloat(rtl.getByTestId('variant-strip-header').style.top)).toBeGreaterThan(bottom)
    // The flip hint is dropped when the frame is narrow on screen.
    expect(rtl.getByTestId('flip-bar').textContent).not.toContain('to flip')
  })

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
