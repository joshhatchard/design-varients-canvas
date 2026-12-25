/** What's new, newest first. Shown on Settings > About. */
export interface ChangelogEntry {
  version: string
  date: string
  items: string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.1.0',
    date: '2026-12-25',
    items: [
      'Infinite canvas of screens with variants for any page, element or the design system.',
      'Bring your own AI: Claude Code, Codex or an Anthropic API key, with a test run and a fallback engine.',
      'Design system interview, token editing and system variants that restyle every screen.',
      'Project home with templates, generated thumbnails and design systems.',
      'Settings for variants, appearance, canvas, export defaults and keyboard shortcuts.',
      'Export to React + Tailwind or HTML.',
    ],
  },
]
