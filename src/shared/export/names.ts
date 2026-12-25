import { componentName } from './react'

/** A filesystem-safe base name for downloads ("My App!" → "my-app"). */
export function fileSafeName(name: string, fallback = 'design'): string {
  const s = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return s || fallback
}

export interface NamedScreen {
  id: string
  name: string
}

/**
 * Unique file slugs and React component names per screen, so two screens both
 * called "Home" export as `home` / `Home` and `home-2` / `Home2`.
 */
export function uniqueScreenNames<T extends NamedScreen>(
  screens: T[],
  /** Base file name per screen (no extension). Default: kebab-case slug. */
  fileBase: (name: string) => string = (n) => fileSafeName(n, 'screen'),
): Map<string, { slug: string; component: string }> {
  const slugs = new Set<string>()
  const comps = new Set<string>()
  const out = new Map<string, { slug: string; component: string }>()
  const uniq = (base: string, taken: Set<string>, sep: string) => {
    let name = base
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base}${sep}${i}`
    taken.add(name.toLowerCase())
    return name
  }
  for (const s of screens) {
    const base = fileBase(s.name)
    out.set(s.id, {
      // landing-page-2, but LandingPage2.
      slug: uniq(base, slugs, base === base.toLowerCase() ? '-' : ''),
      // App and Root clash with the starter's own components.
      component: uniq(componentName(s.name), comps.add('app').add('root'), ''),
    })
  }
  return out
}
