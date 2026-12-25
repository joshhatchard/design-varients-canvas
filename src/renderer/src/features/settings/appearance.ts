import type { AccentColor, AppSettings } from '@shared/types'

/** Accent swatches from the Figma Appearance page: [dark-theme value, light-theme value]. */
export const ACCENTS: Record<AccentColor, { label: string; dark: string; light: string }> = {
  blue: { label: 'Blue', dark: '#0d99ff', light: '#0d99ff' },
  violet: { label: 'Violet', dark: '#a78bfa', light: '#7c3aed' },
  green: { label: 'Green', dark: '#14ae5c', light: '#0f9d4f' },
  orange: { label: 'Orange', dark: '#f24822', light: '#dc3a16' },
  yellow: { label: 'Yellow', dark: '#ffc700', light: '#b88a00' },
  pink: { label: 'Pink', dark: '#ec4899', light: '#db2777' },
}

/** Text colour that reads on the accent (yellow needs dark text). */
export function accentInk(accent: AccentColor, dark: boolean): string {
  return accent === 'yellow' && dark ? '#1a1a1a' : '#ffffff'
}

export interface AppearanceVars {
  vars: Record<string, string | null>
  attrs: Record<string, string | null>
}

/**
 * CSS variables and data attributes on <html> for the user's appearance
 * settings. `null` removes an override so the stylesheet default applies.
 */
export function appearanceFor(ui: AppSettings['ui'], dark: boolean): AppearanceVars {
  const accent = ui?.accent ?? 'blue'
  const custom = accent !== 'blue'
  const value = ACCENTS[accent][dark ? 'dark' : 'light']
  return {
    vars: {
      '--color-brand': custom ? value : null,
      '--color-select': custom ? value : null,
      '--color-brand-hover': custom ? `color-mix(in srgb, ${value} 85%, white)` : null,
      '--color-brand-subtle': custom ? `color-mix(in srgb, ${value} 14%, transparent)` : null,
      '--color-brand-ink': custom ? accentInk(accent, dark) : null,
    },
    attrs: {
      'data-density': ui?.density === 'comfortable' ? 'comfortable' : null,
      'data-reduce-motion': ui?.reduceMotion ? 'true' : null,
      'data-dock-panels': ui?.dockPanels ? 'true' : null,
    },
  }
}

export function applyAppearance(el: HTMLElement, a: AppearanceVars): void {
  for (const [k, v] of Object.entries(a.vars)) {
    if (v === null) el.style.removeProperty(k)
    else el.style.setProperty(k, v)
  }
  for (const [k, v] of Object.entries(a.attrs)) {
    if (v === null) el.removeAttribute(k)
    else el.setAttribute(k, v)
  }
}
