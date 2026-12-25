import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from '../design-system/defaults'
import { buildFromExport, type FigmaApi, type FrameLike, type TextLike } from './figma-build'
import { FIGMA_EXPORT_FORMAT, tokensForFigma, type FigmaExport } from './figma-format'

/** A fake of the Figma API slice the plugin uses, recording what gets built. */
function fakeFigma(installed: string[] = ['Inter|Regular', 'Inter|Bold', 'Inter|Semi Bold']) {
  const page: unknown[] = []
  const vars: { name: string; type: string; values: Record<string, unknown> }[] = []
  const bound: { field: string; variable: string }[] = []
  let id = 0
  const node = (kind: string) => {
    const n: Record<string, unknown> & { children: unknown[]; kind: string } = {
      kind,
      name: '',
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      opacity: 1,
      children: [],
      fills: [],
      strokes: [],
      effects: [],
      resize(w: number, h: number) {
        n.w = w
        n.h = h
      },
      appendChild(c: unknown) {
        n.children.push(c)
      },
      setBoundVariable(field: string, v: { name: string }) {
        bound.push({ field, variable: v.name })
      },
    }
    return n
  }
  const api: FigmaApi = {
    currentPage: { appendChild: (n) => void page.push(n), selection: [] },
    viewport: { scrollAndZoomIntoView: () => {} },
    createFrame: () => node('frame') as unknown as FrameLike,
    createRectangle: () => node('rect') as unknown as FrameLike,
    createText: () => node('text') as unknown as TextLike,
    createNodeFromSvg: (svg) => Object.assign(node('svg'), { svg }) as never,
    createImage: () => ({ hash: `img${++id}` }),
    base64Decode: () => new Uint8Array([1]),
    loadFontAsync: async ({ family, style }) => {
      if (!installed.includes(`${family}|${style}`)) throw new Error('missing font')
    },
    variables: {
      createVariableCollection: () => {
        const modes = [{ modeId: 'm1', name: 'Mode 1' }]
        return {
          id: 'c1',
          modes,
          addMode: (name) => {
            modes.push({ modeId: `m${modes.length + 1}`, name })
            return `m${modes.length}`
          },
          renameMode: (m, name) => void (modes.find((x) => x.modeId === m)!.name = name),
        }
      },
      createVariable: (name, _c, type) => {
        const v = { id: name, name, type, values: {} as Record<string, unknown> }
        vars.push(v)
        return { ...v, setValueForMode: (m: string, val: unknown) => void (v.values[m] = val) }
      },
      setBoundVariableForPaint: (paint, _f, v) => ({ ...paint, boundVariables: { color: v.name } }),
    },
  }
  return { api, page, vars, bound }
}

const tokens = tokensForFigma({ ...DEFAULT_TOKENS, darkColors: { background: '#000000' } })

const data: FigmaExport = {
  format: FIGMA_EXPORT_FORMAT,
  version: 1,
  projectName: 'Acme',
  exportedAt: '2026-01-01',
  tokens,
  screens: [
    {
      name: 'Pricing',
      width: 1440,
      height: 1200,
      canvasX: 1600,
      canvasY: 0,
      root: {
        type: 'frame',
        name: 'Pricing',
        x: 0,
        y: 0,
        w: 1440,
        h: 1200,
        fills: [],
        children: [],
      },
    },
    {
      name: 'Home',
      width: 1440,
      height: 1024,
      canvasX: 0,
      canvasY: 0,
      root: {
        type: 'frame',
        name: 'Home',
        x: 0,
        y: 0,
        w: 1440,
        h: 1024,
        clip: true,
        fills: [{ color: { r: 1, g: 1, b: 1, a: 1 }, token: 'background' }],
        children: [
          {
            type: 'frame',
            name: 'button: Go',
            x: 20,
            y: 30,
            w: 120,
            h: 40,
            fills: [{ color: { r: 0.31, g: 0.27, b: 0.9, a: 1 }, token: 'primary' }],
            radius: [10, 10, 10, 10],
            radiusToken: 'md',
            shadows: [
              {
                color: { r: 0, g: 0, b: 0, a: 0.1 },
                x: 0,
                y: 4,
                blur: 12,
                spread: 0,
                inset: false,
              },
            ],
            children: [
              {
                type: 'text',
                name: 'Go',
                x: 40,
                y: 10,
                w: 20,
                h: 20,
                characters: 'Go',
                fontFamily: 'Inter',
                fontWeight: 600,
                italic: false,
                fontSize: 14,
                lineHeight: 20,
                letterSpacing: 0,
                align: 'LEFT',
                fill: { color: { r: 1, g: 1, b: 1, a: 1 }, token: 'primary-foreground' },
                wrap: false,
              },
            ],
          },
          {
            type: 'text',
            name: 'Body',
            x: 20,
            y: 100,
            w: 300,
            h: 48,
            characters: 'Lorem ipsum dolor',
            fontFamily: 'Fancy Serif',
            fontWeight: 400,
            italic: false,
            fontSize: 16,
            lineHeight: null,
            letterSpacing: 0.5,
            align: 'CENTER',
            fill: { color: { r: 0, g: 0, b: 0, a: 1 } },
            wrap: true,
          },
          { type: 'svg', name: 'svg', x: 0, y: 0, w: 24, h: 24, svg: '<svg></svg>' },
          {
            type: 'image',
            name: 'img',
            x: 0,
            y: 200,
            w: 100,
            h: 100,
            src: 'data:image/png;base64,AAAA',
            fit: 'FILL',
          },
        ],
      },
    },
  ],
}

describe('Figma plugin build', () => {
  it('creates token variables with light and dark modes', async () => {
    const f = fakeFigma()
    const res = await buildFromExport(f.api, data)
    const primary = f.vars.find((v) => v.name === 'color/primary')!
    expect(primary.type).toBe('COLOR')
    expect(Object.keys(primary.values)).toEqual(['m1', 'm2'])
    const bg = f.vars.find((v) => v.name === 'color/background')!
    expect(bg.values.m2).toMatchObject({ r: 0, g: 0, b: 0 })
    expect(f.vars.find((v) => v.name === 'radius/md')!.values.m1).toBe(10)
    expect(f.vars.some((v) => v.name === 'font-size/base')).toBe(true)
    expect(res.variables).toBe(f.vars.length)
  })

  it('builds frames at their canvas positions with bound fills, radii, text and media', async () => {
    const f = fakeFigma()
    const res = await buildFromExport(f.api, data)
    expect(res.frames.map((fr) => fr.name)).toEqual(['Pricing', 'Home'])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- fake nodes
    const [pricing, home] = f.page as Record<string, any>[]
    expect(pricing!.x).toBe(1600)
    expect(home!.x).toBe(0)
    expect(home!.clipsContent).toBe(true)
    expect(home!.fills[0].boundVariables).toEqual({ color: 'color/background' })
    const button = home!.children[0]
    expect(button.fills[0].boundVariables).toEqual({ color: 'color/primary' })
    expect(button.effects[0]).toMatchObject({ type: 'DROP_SHADOW', radius: 12 })
    expect(f.bound.filter((b) => b.variable === 'radius/md')).toHaveLength(4)
    const label = button.children[0]
    expect(label).toMatchObject({
      characters: 'Go',
      fontSize: 14,
      textAutoResize: 'WIDTH_AND_HEIGHT',
    })
    expect(label.fontName).toEqual({ family: 'Inter', style: 'Semi Bold' })
    const body = home!.children[1]
    expect(body.textAutoResize).toBe('HEIGHT')
    expect(body.textAlignHorizontal).toBe('CENTER')
    expect(home!.children[2].kind).toBe('svg')
    expect(home!.children[3].fills[0]).toMatchObject({ type: 'IMAGE', imageHash: 'img1' })
    expect(res.missingFonts).toEqual(['Fancy Serif'])
    expect(body.fontName).toEqual({ family: 'Inter', style: 'Regular' })
  })

  it('can skip variables', async () => {
    const f = fakeFigma()
    const res = await buildFromExport(f.api, data, { variables: false })
    expect(res.variables).toBe(0)
    expect(f.vars).toHaveLength(0)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- fake nodes
    const home = f.page[1] as Record<string, any>
    expect(home.fills[0].boundVariables).toBeUndefined()
  })
})
