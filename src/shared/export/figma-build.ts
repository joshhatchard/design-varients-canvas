import {
  cssColorToFigma,
  fontStyleFor,
  type FColor,
  type FFill,
  type FFrame,
  type FigmaExport,
  type FNode,
  type FText,
} from './figma-format'

/**
 * Builds Figma nodes from a Variant export; the engine of the Figma plugin
 * (plugins/figma). Lives in shared/ so the app's unit tests cover it, and is
 * written against the small slice of the Plugin API it uses (FigmaApi below)
 * instead of the global `figma`. plugins/figma/src/code.ts passes the real one.
 *
 * What it makes:
 *  - a variable collection "<project> tokens": colours (Light and, if the
 *    system has them, Dark modes), radii, spacing and font sizes;
 *  - one frame per screen, laid out where the screens sat on the canvas,
 *    with every box, text, SVG and image at its rendered position;
 *  - fills, strokes and corner radii that match a token are bound to its
 *    variable, so changing the variable restyles the design.
 */

/* ---------- The slice of the Figma Plugin API this file uses ---------- */

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}
export interface SolidPaintLike {
  type: 'SOLID'
  color: { r: number; g: number; b: number }
  opacity?: number
  boundVariables?: unknown
}
export interface ImagePaintLike {
  type: 'IMAGE'
  scaleMode: 'FILL' | 'FIT'
  imageHash: string | null
}
export type PaintLike = SolidPaintLike | ImagePaintLike

export interface VariableLike {
  id: string
  name: string
  setValueForMode(modeId: string, value: unknown): void
}
export interface CollectionLike {
  id: string
  modes: { modeId: string; name: string }[]
  addMode(name: string): string
  renameMode(modeId: string, name: string): void
}

export interface SceneNodeLike {
  name: string
  x: number
  y: number
  opacity: number
  resize(w: number, h: number): void
  remove?(): void
}
export interface FrameLike extends SceneNodeLike {
  fills: readonly PaintLike[] | PaintLike[]
  strokes: readonly PaintLike[] | PaintLike[]
  strokeWeight: number
  strokeAlign: 'INSIDE' | 'OUTSIDE' | 'CENTER'
  topLeftRadius: number
  topRightRadius: number
  bottomRightRadius: number
  bottomLeftRadius: number
  clipsContent: boolean
  effects: readonly unknown[] | unknown[]
  appendChild(child: SceneNodeLike): void
  setBoundVariable(field: string, variable: VariableLike | null): void
}
export interface TextLike extends SceneNodeLike {
  fontName: { family: string; style: string }
  characters: string
  fontSize: number
  lineHeight: { unit: 'PIXELS'; value: number } | { unit: 'AUTO' }
  letterSpacing: { unit: 'PIXELS'; value: number }
  textAlignHorizontal: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED'
  textAutoResize: 'NONE' | 'WIDTH_AND_HEIGHT' | 'HEIGHT'
  textDecoration: 'NONE' | 'UNDERLINE' | 'STRIKETHROUGH'
  fills: readonly PaintLike[] | PaintLike[]
}

export interface FigmaApi {
  currentPage: { appendChild(n: SceneNodeLike): void; selection: readonly SceneNodeLike[] }
  viewport: { scrollAndZoomIntoView(nodes: readonly SceneNodeLike[]): void }
  createFrame(): FrameLike
  createText(): TextLike
  createRectangle(): FrameLike
  createNodeFromSvg(svg: string): SceneNodeLike
  createImage(bytes: Uint8Array): { hash: string }
  loadFontAsync(font: { family: string; style: string }): Promise<void>
  base64Decode(data: string): Uint8Array
  variables: {
    createVariableCollection(name: string): CollectionLike
    createVariable(name: string, collection: CollectionLike, type: 'COLOR' | 'FLOAT'): VariableLike
    setBoundVariableForPaint(
      paint: SolidPaintLike,
      field: 'color',
      variable: VariableLike,
    ): SolidPaintLike
  }
}

/* ---------- Building ---------- */

export interface BuildResult {
  frames: SceneNodeLike[]
  variables: number
  /** Fonts that weren't available and fell back to Inter. */
  missingFonts: string[]
  warnings: string[]
}

export interface BuildOptions {
  /** Create token variables and bind matching values (default true). */
  variables?: boolean
  onProgress?: (message: string) => void
}

const FALLBACK_FONT = { family: 'Inter', style: 'Regular' }

class FontCache {
  private loaded = new Map<string, { family: string; style: string } | null>()
  readonly missing = new Set<string>()
  constructor(private api: FigmaApi) {}

  /** Loads the closest available style; falls back to Inter. */
  async get(
    family: string,
    weight: number,
    italic: boolean,
  ): Promise<{ family: string; style: string }> {
    const key = `${family}|${weight}|${italic}`
    if (this.loaded.has(key)) return this.loaded.get(key) ?? FALLBACK_FONT
    for (const style of fontStyleFor(weight, italic)) {
      try {
        await this.api.loadFontAsync({ family, style })
        this.loaded.set(key, { family, style })
        return { family, style }
      } catch {
        /* try the next spelling */
      }
    }
    this.missing.add(family)
    for (const style of fontStyleFor(weight, italic)) {
      try {
        await this.api.loadFontAsync({ family: 'Inter', style })
        this.loaded.set(key, { family: 'Inter', style })
        return { family: 'Inter', style }
      } catch {
        /* keep trying */
      }
    }
    await this.api.loadFontAsync(FALLBACK_FONT)
    this.loaded.set(key, FALLBACK_FONT)
    return FALLBACK_FONT
  }
}

interface Ctx {
  api: FigmaApi
  fonts: FontCache
  colorVars: Map<string, VariableLike>
  radiusVars: Map<string, VariableLike>
  warnings: string[]
}

function solid(fill: FFill, ctx: Ctx): SolidPaintLike {
  const paint: SolidPaintLike = {
    type: 'SOLID',
    color: { r: fill.color.r, g: fill.color.g, b: fill.color.b },
    opacity: fill.color.a,
  }
  const v = fill.token ? ctx.colorVars.get(fill.token) : undefined
  return v ? ctx.api.variables.setBoundVariableForPaint(paint, 'color', v) : paint
}

const shadowEffect = (s: NonNullable<FFrame['shadows']>[number]) => ({
  type: s.inset ? 'INNER_SHADOW' : 'DROP_SHADOW',
  color: { r: s.color.r, g: s.color.g, b: s.color.b, a: s.color.a },
  offset: { x: s.x, y: s.y },
  radius: s.blur,
  spread: s.spread,
  visible: true,
  blendMode: 'NORMAL',
})

const size = (n: number) => Math.max(0.01, n)

async function buildText(t: FText, ctx: Ctx): Promise<TextLike> {
  const node = ctx.api.createText()
  node.fontName = await ctx.fonts.get(t.fontFamily, t.fontWeight, t.italic)
  node.characters = t.characters
  node.fontSize = Math.max(1, t.fontSize)
  node.lineHeight = t.lineHeight ? { unit: 'PIXELS', value: t.lineHeight } : { unit: 'AUTO' }
  node.letterSpacing = { unit: 'PIXELS', value: t.letterSpacing }
  node.textAlignHorizontal = t.align
  node.textDecoration = t.decoration ?? 'NONE'
  node.fills = [solid(t.fill, ctx)]
  node.name = t.name
  if (t.wrap) {
    // Fixed width so it wraps at the same place; height follows the text.
    node.textAutoResize = 'HEIGHT'
    node.resize(size(t.w + 1), size(t.h))
  } else node.textAutoResize = 'WIDTH_AND_HEIGHT'
  node.x = t.x
  node.y = t.y
  if (t.opacity !== undefined) node.opacity = t.opacity
  return node
}

async function buildNode(n: FNode, ctx: Ctx): Promise<SceneNodeLike | null> {
  if (n.type === 'text') return buildText(n, ctx)
  if (n.type === 'svg') {
    try {
      const node = ctx.api.createNodeFromSvg(n.svg)
      node.name = n.name
      node.x = n.x
      node.y = n.y
      node.resize(size(n.w), size(n.h))
      return node
    } catch {
      ctx.warnings.push(`An icon (${n.name}) couldn't be imported.`)
      return null
    }
  }
  if (n.type === 'image') {
    const rect = ctx.api.createRectangle()
    rect.name = n.name
    rect.x = n.x
    rect.y = n.y
    rect.resize(size(n.w), size(n.h))
    const data = n.src && /^data:image\/[\w+.-]+;base64,/.exec(n.src)
    if (data && n.src) {
      try {
        const img = ctx.api.createImage(ctx.api.base64Decode(n.src.slice(data[0].length)))
        rect.fills = [{ type: 'IMAGE', scaleMode: n.fit, imageHash: img.hash }]
      } catch {
        rect.fills = [{ type: 'SOLID', color: { r: 0.9, g: 0.9, b: 0.9 } }]
      }
    } else rect.fills = [{ type: 'SOLID', color: { r: 0.9, g: 0.9, b: 0.9 } }]
    if (n.radius) setRadius(rect, n.radius)
    return rect
  }
  return buildFrame(n, ctx)
}

function setRadius(node: FrameLike, r: [number, number, number, number]) {
  node.topLeftRadius = r[0]
  node.topRightRadius = r[1]
  node.bottomRightRadius = r[2]
  node.bottomLeftRadius = r[3]
}

async function buildFrame(f: FFrame, ctx: Ctx): Promise<FrameLike> {
  const frame = ctx.api.createFrame()
  frame.name = f.name
  frame.x = f.x
  frame.y = f.y
  frame.resize(size(f.w), size(f.h))
  frame.fills = f.fills.map((fill) => solid(fill, ctx))
  frame.clipsContent = !!f.clip
  if (f.stroke) {
    frame.strokes = [solid(f.stroke.fill, ctx)]
    frame.strokeWeight = f.stroke.weight
    frame.strokeAlign = 'INSIDE'
  }
  if (f.radius) {
    setRadius(frame, f.radius)
    const v = f.radiusToken ? ctx.radiusVars.get(f.radiusToken) : undefined
    if (v)
      for (const field of [
        'topLeftRadius',
        'topRightRadius',
        'bottomRightRadius',
        'bottomLeftRadius',
      ])
        frame.setBoundVariable(field, v)
  }
  if (f.shadows?.length) frame.effects = f.shadows.map(shadowEffect)
  if (f.opacity !== undefined) frame.opacity = f.opacity
  for (const child of f.children) {
    const node = await buildNode(child, ctx)
    if (node) frame.appendChild(node)
  }
  return frame
}

const hexToRgba = (c: FColor | null): Rgba =>
  c ? { r: c.r, g: c.g, b: c.b, a: c.a } : { r: 0, g: 0, b: 0, a: 1 }

function createVariables(data: FigmaExport, ctx: Ctx): number {
  const parseColor = cssColorToFigma
  const api = ctx.api
  const collection = api.variables.createVariableCollection(
    `${data.projectName || 'Variant'} tokens`,
  )
  const light = collection.modes[0]!.modeId
  collection.renameMode(light, 'Light')
  const dark = data.tokens.darkColors ? collection.addMode('Dark') : null
  let count = 0
  for (const [name, value] of Object.entries(data.tokens.colors)) {
    const c = parseColor(value)
    if (!c) continue
    const v = api.variables.createVariable(`color/${name}`, collection, 'COLOR')
    v.setValueForMode(light, hexToRgba(c))
    if (dark) {
      const d = data.tokens.darkColors?.[name]
      v.setValueForMode(dark, hexToRgba((d && parseColor(d)) || c))
    }
    ctx.colorVars.set(name, v)
    count++
  }
  const float = (name: string, value: number) => {
    const v = api.variables.createVariable(name, collection, 'FLOAT')
    v.setValueForMode(light, value)
    if (dark) v.setValueForMode(dark, value)
    count++
    return v
  }
  for (const [name, value] of Object.entries(data.tokens.radius))
    ctx.radiusVars.set(name, float(`radius/${name}`, value))
  float('spacing/unit', data.tokens.spacing)
  for (const [name, value] of Object.entries(data.tokens.fontSizes))
    float(`font-size/${name}`, value)
  return count
}

export async function buildFromExport(
  api: FigmaApi,
  data: FigmaExport,
  opts: BuildOptions = {},
): Promise<BuildResult> {
  const ctx: Ctx = {
    api,
    fonts: new FontCache(api),
    colorVars: new Map(),
    radiusVars: new Map(),
    warnings: [],
  }
  let variables = 0
  if (opts.variables !== false) {
    try {
      variables = createVariables(data, ctx)
    } catch {
      ctx.warnings.push("Variables couldn't be created here, so colours are plain values.")
    }
  }
  // Keep the canvas arrangement, shifted so the left-most screen starts at 0,0.
  const minX = Math.min(...data.screens.map((s) => s.canvasX))
  const minY = Math.min(...data.screens.map((s) => s.canvasY))
  const frames: SceneNodeLike[] = []
  for (const [i, screen] of data.screens.entries()) {
    opts.onProgress?.(`Building ${screen.name} (${i + 1} of ${data.screens.length})`)
    const frame = await buildFrame(
      { ...screen.root, x: screen.canvasX - minX, y: screen.canvasY - minY, name: screen.name },
      ctx,
    )
    api.currentPage.appendChild(frame)
    frames.push(frame)
  }
  return { frames, variables, missingFonts: [...ctx.fonts.missing], warnings: ctx.warnings }
}
