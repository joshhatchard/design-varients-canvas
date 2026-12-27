import { CompareView } from './CompareView'
import { MixDialog } from './MixDialog'
import { RemixDialog } from './RemixDialog'
import { useVariantKeys } from './useVariantKeys'
import { VariantTray } from './VariantTray'

/**
 * Screen-space variants UI that sits over the canvas: the docked tray for the
 * active group, compare mode, and the variant keyboard shortcuts. Mount once,
 * inside a positioned container around the canvas.
 */
export function VariantsLayer() {
  useVariantKeys()
  return (
    <>
      <VariantTray />
      <CompareView />
      <MixDialog />
      <RemixDialog />
    </>
  )
}
