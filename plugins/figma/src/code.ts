import { isFigmaExport } from '../../../src/shared/export/figma-format'
import { buildFromExport, type FigmaApi } from '../../../src/shared/export/figma-build'

/**
 * Variant → Figma plugin. The UI (ui.html) reads a .figma.json file exported
 * from Variant and posts it here; this builds the frames and variables on the
 * current page.
 */
figma.showUI(__html__, { width: 360, height: 300, themeColors: true })

type FromUi = { type: 'import'; json: string; variables: boolean } | { type: 'close' }

figma.ui.onmessage = async (msg: FromUi) => {
  if (msg.type === 'close') return figma.closePlugin()
  if (msg.type !== 'import') return
  let data: unknown
  try {
    data = JSON.parse(msg.json)
  } catch {
    figma.ui.postMessage({ type: 'error', message: 'That file is not valid JSON.' })
    return
  }
  if (!isFigmaExport(data)) {
    figma.ui.postMessage({
      type: 'error',
      message: 'That file is not a Variant Figma export. In Variant, use Export → Figma.',
    })
    return
  }
  try {
    const result = await buildFromExport(figma as unknown as FigmaApi, data, {
      variables: msg.variables,
      onProgress: (message) => figma.ui.postMessage({ type: 'progress', message }),
    })
    figma.currentPage.selection = result.frames as unknown as SceneNode[]
    figma.viewport.scrollAndZoomIntoView(result.frames as unknown as SceneNode[])
    const notes = [
      `Imported ${result.frames.length} screen${result.frames.length === 1 ? '' : 's'}` +
        (result.variables ? ` and ${result.variables} variables.` : '.'),
      ...(result.missingFonts.length
        ? [`Not installed, used Inter instead: ${result.missingFonts.join(', ')}.`]
        : []),
      ...result.warnings,
    ]
    figma.ui.postMessage({ type: 'done', message: notes.join(' ') })
    figma.notify(notes[0]!)
  } catch (e) {
    figma.ui.postMessage({ type: 'error', message: (e as Error).message || String(e) })
  }
}
