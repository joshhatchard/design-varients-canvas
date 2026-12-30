import { describe, expect, it } from 'vitest'
import { DEFAULT_TOKENS } from '@shared/design-system/defaults'
import { listElementIds } from '@shared/html/element-ids'
import { migrateProject } from '@shared/persistence/schema'
import { createEmptyProject } from '../../state/project-store'
import { groupDesignSystems, systemLabel, systemSummary } from './design-systems'
import {
  duplicateProject,
  filterProjects,
  formatDeleted,
  formatEdited,
  greeting,
  projectFromDesignSystem,
  projectNameFromPrompt,
} from './project-actions'
import { createProjectFromTemplate, TEMPLATES, templateFrames } from './templates'
import { fitFrames, svgDataUrl, thumbnailSvg } from './thumbnail-svg'

describe('thumbnails', () => {
  const size = { width: 280, height: 168, padding: 16 }
  it('fits frames inside the box keeping proportions', () => {
    const { rects } = fitFrames(
      [
        { x: 0, y: 0, width: 1440, height: 1024 },
        { x: 1600, y: 0, width: 1440, height: 1024 },
      ],
      size,
    )
    expect(rects).toHaveLength(2)
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(16)
      expect(r.x + r.width).toBeLessThanOrEqual(264.1)
      expect(r.y).toBeGreaterThanOrEqual(16)
      expect(r.y + r.height).toBeLessThanOrEqual(152.1)
    }
    expect(rects[0]!.width / rects[0]!.height).toBeCloseTo(1440 / 1024, 1)
  })
  it('paints with the project tokens and is deterministic', () => {
    const tokens = structuredClone(DEFAULT_TOKENS)
    tokens.colors.primary = '#ff00aa'
    const input = { tokens, frames: [{ x: 0, y: 0, width: 390, height: 844 }] }
    const a = thumbnailSvg(input, size)
    expect(a).toContain('#ff00aa')
    expect(a.startsWith('<svg')).toBe(true)
    expect(thumbnailSvg(input, size)).toBe(a)
    expect(svgDataUrl(a)).toMatch(/^data:image\/svg\+xml/)
  })
  it('shows the palette for an empty project and escapes values', () => {
    const tokens = structuredClone(DEFAULT_TOKENS)
    tokens.colors.background = '"><script>'
    const svg = thumbnailSvg({ tokens, frames: [] }, size)
    expect(svg).not.toContain('<script>')
    expect(svg).toContain(tokens.colors.accent)
  })
})

describe('templates', () => {
  it('have unique ids and one blank start', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length)
    expect(TEMPLATES.filter((t) => t.runInterview).map((t) => t.id)).toEqual(['blank'])
  })
  it.each(TEMPLATES.filter((t) => t.screens.length > 0).map((t) => [t.id, t] as const))(
    '%s uses token classes only',
    (_id, t) => {
      for (const s of t.screens) {
        expect(s.html).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(|style=|<script/i)
        expect(s.html).not.toMatch(/https?:\/\//)
      }
    },
  )
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s makes a valid project', (_id, t) => {
    const p = createProjectFromTemplate(t)
    expect(p.screens).toHaveLength(t.screens.length)
    expect(p.onboarded).toBe(!t.runInterview)
    expect(p.designSystem.tokens).toEqual(t.tokens)
    for (const s of p.screens) {
      const v = s.variants[0]!
      expect(s.currentVariantId).toBe(v.id)
      expect(v.status).toBe('ready')
      expect(listElementIds(v.html).length).toBeGreaterThan(5)
    }
    // Survives the persistence layer's load-time repair unchanged in shape.
    const loaded = migrateProject(JSON.parse(JSON.stringify(p)))
    expect(loaded.screens.map((s) => s.name)).toEqual(t.screens.map((s) => s.name))
    expect(loaded.screens[0]?.variants[0]?.html ?? '').toBe(p.screens[0]?.variants[0]?.html ?? '')
  })
  it('lays screens out without overlap', () => {
    const frames = templateFrames(TEMPLATES.find((t) => t.id === 'mobile-app')!)
    expect(frames[1]!.x).toBeGreaterThan(frames[0]!.x + frames[0]!.width)
  })
  it('gives each new project fresh ids', () => {
    const t = TEMPLATES[1]!
    expect(createProjectFromTemplate(t).id).not.toBe(createProjectFromTemplate(t).id)
  })
})

describe('project actions', () => {
  it('duplicates with new ids', () => {
    const p = createProjectFromTemplate(TEMPLATES[1]!)
    const d = duplicateProject(p)
    expect(d.id).not.toBe(p.id)
    expect(d.designSystem.id).not.toBe(p.designSystem.id)
    expect(d.name).toBe(`${p.name} copy`)
    expect(d.screens).toHaveLength(p.screens.length)
    d.screens[0]!.name = 'changed'
    expect(p.screens[0]!.name).not.toBe('changed')
  })
  it('starts a project from a design system', () => {
    const src = createProjectFromTemplate(TEMPLATES[2]!)
    const p = projectFromDesignSystem(src.designSystem, 'New')
    expect(p.screens).toHaveLength(0)
    expect(p.onboarded).toBe(true)
    expect(p.designSystem.tokens).toEqual(src.designSystem.tokens)
    expect(p.designSystem.id).not.toBe(src.designSystem.id)
  })
  it('filters and sorts', () => {
    const rows = [
      { name: 'Zeta', updatedAt: '2026-01-02' },
      { name: 'Café app', updatedAt: '2026-01-03' },
      { name: 'alpha', updatedAt: '2026-01-01' },
    ]
    expect(filterProjects(rows, '', 'edited').map((r) => r.name)).toEqual([
      'Café app',
      'Zeta',
      'alpha',
    ])
    expect(filterProjects(rows, '', 'name').map((r) => r.name)).toEqual([
      'alpha',
      'Café app',
      'Zeta',
    ])
    expect(filterProjects(rows, 'CAFE', 'edited').map((r) => r.name)).toEqual(['Café app'])
  })
  it('formats edit times', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    expect(formatEdited('2026-12-25T11:59:30Z', now)).toBe('Edited just now')
    expect(formatEdited('2026-12-25T09:00:00Z', now)).toBe('Edited 3 hours ago')
    expect(formatEdited('2026-12-24T11:00:00Z', now)).toBe('Edited yesterday')
    expect(formatEdited('nope', now)).toBe('Edited')
  })
  it('empty projects come from the store helper', () => {
    expect(createEmptyProject('X').name).toBe('X')
  })
})

describe('home helpers', () => {
  it('names a project from a prompt', () => {
    expect(projectNameFromPrompt('a pricing page for a yoga studio')).toBe(
      'Pricing page for a yoga',
    )
    expect(projectNameFromPrompt('   ')).toBe('Untitled')
    expect(projectNameFromPrompt('Design me a dashboard!!')).toBe('Dashboard')
  })
  it('greets by time of day', () => {
    expect(greeting(8)).toBe('Good morning')
    expect(greeting(14)).toBe('Good afternoon')
    expect(greeting(21)).toBe('Good evening')
    expect(greeting(2)).toBe('Good evening')
  })
  it('groups projects that share a design system', () => {
    const a = createProjectFromTemplate(TEMPLATES[1]!)
    const b = createProjectFromTemplate(TEMPLATES[1]!)
    const c = createProjectFromTemplate(TEMPLATES[3]!)
    const groups = groupDesignSystems([a, b, c])
    expect(groups.map((g) => g.projects.length).sort()).toEqual([1, 2])
    expect(systemLabel(a.designSystem)).toBe('SaaS website')
    expect(systemSummary(c.designSystem)).toMatch(/radius$/)
  })
})

describe('switched design systems', () => {
  it('keeps the source name when a newer project switched to it', () => {
    const source = createEmptyProject('B')
    const switched = createEmptyProject('A')
    source.updatedAt = '2026-01-01T00:00:00Z'
    switched.updatedAt = '2026-02-01T00:00:00Z'
    switched.designSystem.history = [
      {
        id: 'dsv_1',
        label: 'Switched to B',
        source: 'preset',
        sections: [],
        tokens: structuredClone(switched.designSystem.tokens),
        createdAt: switched.updatedAt,
      },
    ]
    const [group] = groupDesignSystems([switched, source])
    expect(group!.system.name).toBe(source.designSystem.name)
    expect(group!.projects).toHaveLength(2)
  })
})

describe('switched systems with kept colours', () => {
  it('counts with the source system, under its name, also after a fine-tune', () => {
    const source = createEmptyProject('B')
    const switched = createEmptyProject('A')
    switched.updatedAt = '2030-01-01T00:00:00Z'
    switched.designSystem.tokens.colors.mine = '#00ff00'
    const version = (label: string) => ({
      id: `dsv_${label}`,
      label,
      source: 'preset' as const,
      sections: [],
      tokens: structuredClone(switched.designSystem.tokens),
      createdAt: switched.updatedAt,
    })
    for (const history of [
      [version('Switched to B')],
      [version('Switched to B'), version('Fine-tuned')],
    ]) {
      switched.designSystem.history = history
      const groups = groupDesignSystems([switched, source])
      expect(groups).toHaveLength(1)
      expect(groups[0]!.system.name).toBe(source.designSystem.name)
      expect(groups[0]!.projects).toEqual([switched, source])
    }
  })
})

describe('trash', () => {
  it('formats deletion times', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    expect(formatDeleted('2026-12-25T09:00:00Z', now)).toBe('Deleted 3 hours ago')
  })
})
