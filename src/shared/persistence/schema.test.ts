import { describe, expect, it } from 'vitest'
import { createDesignSystem } from '../design-system/defaults'
import { PROJECT_SCHEMA_VERSION, type Project } from '../types/project'
import {
  migrateProject,
  ProjectLoadError,
  runMigrations,
  schemaVersionOf,
  summarizeRaw,
  tryMigrateProject,
} from './schema'
import { parseProjectFile, serializeProjectFile } from './project-file'

function project(): Project {
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: 'prj_test',
    name: 'Test',
    onboarded: true,
    designSystem: createDesignSystem('Test system'),
    screens: [
      {
        id: 'scr_1',
        name: 'Home',
        device: 'desktop',
        frame: { x: 0, y: 0, width: 1440, height: 1024 },
        variants: [
          {
            id: 'var_ok',
            screenId: 'scr_1',
            label: 'A',
            html: '<div data-dv-id="el_aaaaaa">Hi</div>',
            source: { kind: 'generate', prompt: 'home' },
            status: 'ready',
            createdAt: '2026-01-01',
          },
          {
            id: 'var_cut',
            screenId: 'scr_1',
            label: 'B',
            html: '<div data-dv-id="el_bbbbbb"><sec',
            source: { kind: 'generate', prompt: 'home' },
            status: 'streaming',
            createdAt: '2026-01-01',
          },
        ],
        currentVariantId: 'var_ok',
        variantGroups: [
          {
            id: 'grp_1',
            screenId: 'scr_1',
            scope: { kind: 'screen' },
            prompt: 'home',
            variantIds: ['var_ok', 'var_cut', 'var_gone'],
            status: 'generating',
            createdAt: '2026-01-01',
          },
        ],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
    chat: [
      {
        id: 'msg_1',
        role: 'assistant',
        content: 'Working',
        context: { kind: 'project' },
        status: 'streaming',
        createdAt: '2026-01-01',
      },
    ],
    viewport: { x: 1, y: 2, zoom: 0.75 },
    createdAt: '2026-01-01',
    updatedAt: '2026-01-02',
  }
}

describe('migrations', () => {
  it('reads the schema version', () => {
    expect(schemaVersionOf({ schemaVersion: 3 })).toBe(3)
    expect(schemaVersionOf({})).toBe(0)
    expect(schemaVersionOf('nope')).toBe(0)
  })

  it('runs each migration in order up to the target', () => {
    const seen: number[] = []
    const out = runMigrations(
      { id: 'prj_x' },
      {
        0: (r) => (seen.push(0), { ...r, a: 1 }),
        1: (r) => (seen.push(1), { ...r, b: (r.a as number) + 1 }),
      },
      2,
    )
    expect(seen).toEqual([0, 1])
    expect(out).toMatchObject({ a: 1, b: 2, schemaVersion: 2 })
  })

  it('refuses files from a newer app', () => {
    expect(() => migrateProject({ ...project(), schemaVersion: 99 })).toThrow(ProjectLoadError)
  })

  it('reports a missing migration', () => {
    expect(() => runMigrations({ schemaVersion: 1 }, {}, 3)).toThrow(/No migration from schema 1/)
  })

  it('rejects things that are not projects', () => {
    expect(() => migrateProject(null)).toThrow(ProjectLoadError)
    expect(() => migrateProject({ id: 'scr_1' })).toThrow(ProjectLoadError)
    expect(tryMigrateProject([])).toBeNull()
  })
})

describe('normalizeProject', () => {
  it.each([0.5, 0.6, 0.35])('reveals the card from the old starting view at %s zoom', (zoom) => {
    const p = migrateProject({ ...project(), schemaVersion: 1, viewport: { x: -80, y: -80, zoom } })
    expect(p.viewport).toEqual({ x: -520, y: -80, zoom })
    expect(migrateProject(p).viewport).toEqual(p.viewport)
  })

  it.each([
    { x: -79, y: -80, zoom: 0.6 },
    { x: -80, y: -80, zoom: 0.75 },
  ])('preserves a moved viewport %j', (viewport) => {
    expect(migrateProject({ ...project(), viewport }).viewport).toEqual(viewport)
  })

  it('keeps the former starting viewport when saved by the current version', () => {
    const viewport = { x: -80, y: -80, zoom: 0.5 }
    const saved = serializeProjectFile({ ...project(), viewport }, '0.1.0')
    expect(parseProjectFile(saved).viewport).toEqual(viewport)
  })

  it('keeps a current project intact apart from interrupted work', () => {
    const p = migrateProject(project())
    expect(p.name).toBe('Test')
    expect(p.viewport).toEqual({ x: 1, y: 2, zoom: 0.75 })
    const [ok, cut] = p.screens[0]!.variants
    expect(ok!.status).toBe('ready')
    expect(cut!.status).toBe('error')
    expect(cut!.error).toBe('Interrupted')
    const g = p.screens[0]!.variantGroups[0]!
    expect(g.status).toBe('open')
    expect(g.variantIds).toEqual(['var_ok', 'var_cut'])
    expect(p.chat[0]!.status).toBe('error')
  })

  it('keeps a microflow kind and treats missing or unknown kinds as pages', () => {
    const p = migrateProject({
      id: 'prj_flow',
      name: 'Flows',
      screens: [
        { id: 'scr_a', kind: 'microflow', frame: { x: 0, y: 0, width: 480, height: 360 } },
        { id: 'scr_b' },
        { id: 'scr_c', kind: 'rocket' },
      ],
    })
    expect(p.screens.map((s) => s.kind)).toEqual(['microflow', undefined, undefined])
    expect(p.screens[0]!.frame).toMatchObject({ width: 480, height: 360 })
    expect('kind' in p.screens[2]!).toBe(false)
    // A saved project round-trips its microflow.
    expect(migrateProject(JSON.parse(JSON.stringify(p))).screens[0]!.kind).toBe('microflow')
  })

  it('keeps a microflow variant’s prototype script and drops anything that isn’t one', () => {
    const variant = (id: string, script: unknown) => ({
      id,
      screenId: 'scr_a',
      label: id,
      html: '<main data-part="root"></main>',
      source: { kind: 'manual' },
      status: 'ready',
      createdAt: '',
      script,
    })
    const p = migrateProject({
      id: 'prj_flow',
      name: 'Flows',
      screens: [
        {
          id: 'scr_a',
          kind: 'microflow',
          variants: [
            variant('var_js', '  const a = 1  '),
            variant('var_obj', { evil: true }),
            variant('var_empty', '   '),
          ],
        },
      ],
    })
    const [js, obj, empty] = p.screens[0]!.variants
    expect(js!.script).toBe('const a = 1')
    expect('script' in obj!).toBe(false)
    expect('script' in empty!).toBe(false)
    // Saved and loaded again, unchanged; older variants without one stay without.
    const again = migrateProject(JSON.parse(JSON.stringify(p))).screens[0]!.variants
    expect(again.map((v) => v.script)).toEqual(['const a = 1', undefined, undefined])
  })

  it('fills a bare v0 project with defaults', () => {
    const p = migrateProject({ id: 'prj_old', name: 'Old', screens: [{ id: 'scr_1' }] })
    expect(p.schemaVersion).toBe(PROJECT_SCHEMA_VERSION)
    expect(p.designSystem.tokens.colors.primary).toMatch(/^#/)
    expect(p.screens[0]!.frame.width).toBe(1440)
    expect(p.screens[0]!.variants).toEqual([])
    expect(p.chat).toEqual([])
  })

  it('merges partial tokens over defaults and drops a dangling current variant', () => {
    const raw = project() as unknown as Record<string, unknown>
    const ds = raw.designSystem as Project['designSystem']
    ;(ds.tokens as unknown as Record<string, unknown>).radius = { sm: '2px' }
    raw.screens = [{ ...project().screens[0]!, currentVariantId: 'var_missing' }]
    const p = migrateProject(raw)
    expect(p.designSystem.tokens.radius.sm).toBe('2px')
    expect(p.designSystem.tokens.radius.lg).toBeTruthy()
    expect(p.screens[0]!.currentVariantId).toBeUndefined()
  })

  it('keeps component recipes and dark colours', () => {
    const raw = project()
    raw.designSystem.tokens.darkColors = { background: '#000000' }
    const p = migrateProject(raw)
    expect(p.designSystem.tokens.darkColors?.background).toBe('#000000')
    expect(p.designSystem.tokens.components?.buttonPrimary).toBeTruthy()
  })

  it('summarises raw JSON cheaply', () => {
    expect(summarizeRaw(project())).toMatchObject({ id: 'prj_test', screenCount: 1 })
    expect(summarizeRaw({ id: 'x' })).toBeNull()
  })
})

describe('project files', () => {
  it('round-trips with a fresh id by default', () => {
    const text = serializeProjectFile(project(), '0.1.0')
    expect(JSON.parse(text).format).toBe('variant-project')
    const imported = parseProjectFile(text)
    expect(imported.id).not.toBe('prj_test')
    expect(imported.id).toMatch(/^prj_/)
    expect(imported.name).toBe('Test')
    expect(parseProjectFile(text, { keepId: true }).id).toBe('prj_test')
  })

  it('accepts a bare project JSON', () => {
    expect(parseProjectFile(JSON.stringify(project()), { keepId: true }).id).toBe('prj_test')
  })

  it('explains bad files', () => {
    expect(() => parseProjectFile('not json')).toThrow(/not valid JSON/)
    expect(() => parseProjectFile('{"format":"variant-project"}')).toThrow(/Not a Variant project/)
  })
})
