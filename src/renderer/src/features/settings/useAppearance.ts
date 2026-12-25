import { useEffect } from 'react'
import { useSettings } from '../../state/settings-store'
import { appearanceFor, applyAppearance } from './appearance'

/**
 * Applies accent, density, reduce-motion and dock settings to <html>
 * (accent as CSS variables, the rest as data-* attributes other modules can
 * style against). Mounted once by SettingsDialog, which is always rendered.
 */
export function useAppearance(): void {
  const ui = useSettings((s) => s.settings.ui)
  const theme = useSettings((s) => s.settings.theme)
  useEffect(() => {
    const root = document.documentElement
    const apply = () => applyAppearance(root, appearanceFor(ui, root.classList.contains('dark')))
    // App.tsx toggles .dark from the theme; read it after that effect runs.
    const raf = requestAnimationFrame(apply)
    apply()
    const mo = new MutationObserver(apply)
    mo.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => {
      cancelAnimationFrame(raf)
      mo.disconnect()
    }
  }, [ui, theme])
}
