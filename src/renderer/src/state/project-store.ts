import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { createDesignSystem } from '@shared/design-system/defaults'
import {
  newChatMessageId,
  newNoteId,
  newProjectId,
  newScreenId,
  newVariantGroupId,
  newVariantId,
  nowIso,
} from '@shared/ids'
import type {
  CanvasNote,
  CanvasViewport,
  ChatMessage,
  DesignSystem,
  DesignSystemVariantGroup,
  DesignTokens,
  DevicePreset,
  NoteColor,
  NoteId,
  PageBrief,
  Project,
  ProjectId,
  RemixPick,
  Screen,
  ScreenId,
  ScreenKind,
  Variant,
  VariantGroup,
  VariantGroupId,
  VariantId,
  VariantScope,
  VariantSource,
} from '@shared/types'
import {
  DEFAULT_PROJECT_VIEWPORT,
  DEVICE_SIZES,
  PROJECT_SCHEMA_VERSION,
  isMicroflow,
} from '@shared/types'

/**
 * The open project document and every mutation on it. Features read with
 * selectors (`useProject(s => ...)`) and mutate only through these actions so
 * autosave and undo (TODO) see every change.
 */
export interface ProjectState {
  project: Project | null
  dirty: boolean
  /** Undo history: previous project snapshots (immer keeps them cheap via structural sharing). */
  past: Project[]
  future: Project[]

  undo(): void
  redo(): void

  newProject(name?: string): Project
  load(project: Project): void
  close(): void
  rename(name: string): void
  markOnboarded(): void
  setViewport(v: CanvasViewport): void

  addScreen(args: {
    name: string
    /** 'microflow' for a live-interaction frame; absent for a page. */
    kind?: ScreenKind
    device?: DevicePreset | 'custom'
    brief?: PageBrief
    at?: { x: number; y: number }
    /** Frame size; defaults to the device's size. Needed for a 'custom' device. */
    size?: { width: number; height: number }
    /** Starting page: added as a ready manual variant and made current, in the same undo step. */
    html?: string
    /** A microflow's prototype script for the starting page (with `html`). */
    script?: string
  }): ScreenId
  updateScreen(
    id: ScreenId,
    patch: Partial<Pick<Screen, 'name' | 'device' | 'frame' | 'brief'>>,
  ): void
  /**
   * Move several screens at once as one undo step. Calls with the same set of
   * ids inside the coalesce window (a drag, held arrow keys) merge into one step.
   */
  moveScreens(moves: { id: ScreenId; x: number; y: number }[]): void
  removeScreen(id: ScreenId): void
  /** Remove several screens as one undo step. */
  removeScreens(ids: ScreenId[]): void

  /** Puts a sticky note or comment on the canvas; returns its id. */
  addNote(args: {
    kind: CanvasNote['kind']
    x: number
    y: number
    text?: string
    color?: NoteColor
  }): NoteId | null
  /** Typing and dragging coalesce into one undo step per note. */
  updateNote(
    id: NoteId,
    patch: Partial<Pick<CanvasNote, 'x' | 'y' | 'text' | 'color' | 'resolved'>>,
  ): void
  removeNote(id: NoteId): void
  duplicateScreen(id: ScreenId): ScreenId | null

  /** Creates a group with `count` pending variants; returns their ids. */
  startVariantGroup(args: {
    screenId: ScreenId
    scope: VariantScope
    prompt: string
    count: number
    source: (index: number) => VariantSource
    remix?: RemixPick[]
  }): { groupId: VariantGroupId; variantIds: VariantId[] }
  updateVariant(
    screenId: ScreenId,
    variantId: VariantId,
    patch: Partial<Omit<Variant, 'id' | 'screenId'>>,
  ): void
  setGroupStatus(screenId: ScreenId, groupId: VariantGroupId, status: VariantGroup['status']): void
  pickVariant(screenId: ScreenId, groupId: VariantGroupId, variantId: VariantId): void
  setCurrentVariant(screenId: ScreenId, variantId: VariantId): void
  /**
   * Adds a ready variant and makes it current (manual edits, direct AI edits).
   * On a microflow, a variant that doesn't say otherwise keeps its parent's
   * prototype script (`script` absent: inherited; `''`: none), so text edits,
   * blocks and element edits never drop the behaviour.
   */
  commitVariant(
    screenId: ScreenId,
    variant: Omit<Variant, 'id' | 'screenId' | 'createdAt' | 'status'>,
  ): VariantId

  updateDesignSystem(
    patch: Partial<Pick<DesignSystem, 'name' | 'brief' | 'guidelines' | 'history' | 'tokens'>>,
  ): void
  setTokens(tokens: DesignTokens): void
  /** Adds an alternative design system; the current one stays as it is. */
  addDesignSystem(system: DesignSystem): void
  removeDesignSystem(id: DesignSystem['id']): void
  addDesignSystemGroup(group: Omit<DesignSystemVariantGroup, 'id' | 'createdAt'>): VariantGroupId
  updateDesignSystemGroup(id: VariantGroupId, patch: Partial<DesignSystemVariantGroup>): void

  addMessage(msg: Omit<ChatMessage, 'id' | 'createdAt'>): ChatMessage['id']
  updateMessage(id: ChatMessage['id'], patch: Partial<ChatMessage>): void
}

export function createEmptyProject(name = 'Untitled'): Project {
  const now = nowIso()
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: newProjectId(),
    name,
    onboarded: false,
    designSystem: createDesignSystem(`${name} system`),
    screens: [],
    chat: [],
    viewport: { ...DEFAULT_PROJECT_VIEWPORT },
    createdAt: now,
    updatedAt: now,
  }
}

export const SCREEN_GAP = 160
const HISTORY_LIMIT = 100
/** Successive changes with the same key inside this window become one undo step (drags, typing). */
const COALESCE_MS = 600

type HistoryMode = 'record' | 'skip' | { coalesce: string }

export const useProject = create<ProjectState>()(
  immer((set, get) => {
    let lastCoalesce: { key: string; at: number } | null = null
    /**
     * Mutate the open project; bumps updatedAt, marks dirty and records undo
     * history. Streaming/background updates pass 'skip' so they don't flood it.
     */
    const mutate = (fn: (p: Project) => void, history: HistoryMode = 'record') => {
      const before = get().project
      if (!before) return
      let record = history === 'record'
      if (typeof history === 'object') {
        const now = Date.now()
        record = !(
          lastCoalesce &&
          lastCoalesce.key === history.coalesce &&
          now - lastCoalesce.at < COALESCE_MS
        )
        lastCoalesce = { key: history.coalesce, at: now }
      } else lastCoalesce = null
      set((s) => {
        if (!s.project) return
        fn(s.project)
        s.project.updatedAt = nowIso()
        s.dirty = true
        if (record) {
          s.past.push(before as never)
          if (s.past.length > HISTORY_LIMIT) s.past.shift()
          s.future = []
        }
      })
    }
    const findScreen = (p: Project, id: ScreenId) => p.screens.find((s) => s.id === id)

    return {
      project: null,
      dirty: false,
      past: [],
      future: [],

      undo: () =>
        set((s) => {
          const prev = s.past.pop()
          if (!prev || !s.project) return
          s.future.push(s.project)
          s.project = { ...prev, viewport: s.project.viewport }
          s.dirty = true
          lastCoalesce = null
        }),
      redo: () =>
        set((s) => {
          const next = s.future.pop()
          if (!next || !s.project) return
          s.past.push(s.project)
          s.project = { ...next, viewport: s.project.viewport }
          s.dirty = true
          lastCoalesce = null
        }),

      newProject(name) {
        const p = createEmptyProject(name)
        set({ project: p, dirty: true, past: [], future: [] })
        return p
      },
      load: (project) => set({ project, dirty: false, past: [], future: [] }),
      close: () => set({ project: null, dirty: false, past: [], future: [] }),
      rename: (name) => mutate((p) => void (p.name = name), { coalesce: 'rename' }),
      markOnboarded: () => mutate((p) => void (p.onboarded = true), 'skip'),
      setViewport: (v) =>
        set((s) => {
          if (s.project) s.project.viewport = v
        }),

      addScreen({ name, kind, device, brief, at, size: customSize, html, script }) {
        const id = newScreenId()
        mutate((p) => {
          const d = device ?? 'desktop'
          const size = customSize ?? DEVICE_SIZES[d === 'custom' ? 'desktop' : d]
          const last = p.screens[p.screens.length - 1]
          const x = at?.x ?? (last ? last.frame.x + last.frame.width + SCREEN_GAP : 0)
          const y = at?.y ?? (last ? last.frame.y : 0)
          const now = nowIso()
          p.screens.push({
            id,
            name,
            ...(kind === 'microflow' ? { kind } : {}),
            device: d,
            frame: { x, y, ...size },
            brief,
            variants: [],
            variantGroups: [],
            createdAt: now,
            updatedAt: now,
          })
          if (html !== undefined) {
            const screen = p.screens[p.screens.length - 1]!
            const variantId = newVariantId()
            screen.variants.push({
              id: variantId,
              screenId: id,
              label: 'Blank',
              html,
              ...(kind === 'microflow' && script ? { script } : {}),
              source: { kind: 'manual' },
              status: 'ready',
              createdAt: now,
            })
            screen.currentVariantId = variantId
          }
        })
        return id
      },
      updateScreen: (id, patch) =>
        mutate(
          (p) => {
            const s = findScreen(p, id)
            if (s) Object.assign(s, patch, { updatedAt: nowIso() })
          },
          { coalesce: `screen:${id}:${Object.keys(patch).sort().join(',')}` },
        ),
      moveScreens: (moves) =>
        mutate(
          (p) => {
            const now = nowIso()
            for (const m of moves) {
              const s = findScreen(p, m.id)
              if (!s) continue
              s.frame.x = m.x
              s.frame.y = m.y
              s.updatedAt = now
            }
          },
          {
            coalesce: `move:${moves
              .map((m) => m.id)
              .sort()
              .join(',')}`,
          },
        ),
      removeScreen: (id) => mutate((p) => void (p.screens = p.screens.filter((s) => s.id !== id))),
      removeScreens: (ids) =>
        mutate((p) => void (p.screens = p.screens.filter((s) => !ids.includes(s.id)))),
      addNote({ kind, x, y, text = '', color }) {
        if (!get().project) return null
        const id = newNoteId()
        const note: CanvasNote = {
          id,
          kind,
          x: Math.round(x),
          y: Math.round(y),
          text,
          createdAt: nowIso(),
        }
        if (kind === 'sticky') note.color = color ?? 'yellow'
        mutate((p) => void (p.notes ??= []).push(note))
        return id
      },
      updateNote: (id, patch) =>
        mutate(
          (p) => {
            const n = p.notes?.find((x) => x.id === id)
            if (n) Object.assign(n, patch)
          },
          { coalesce: `note:${id}:${Object.keys(patch).sort().join(',')}` },
        ),
      removeNote: (id) =>
        mutate((p) => {
          if (p.notes) p.notes = p.notes.filter((n) => n.id !== id)
        }),
      duplicateScreen(id) {
        const src = get().project && findScreen(get().project!, id)
        if (!src) return null
        const newId = newScreenId()
        mutate((p) => {
          const copy: Screen = structuredClone(JSON.parse(JSON.stringify(src)))
          copy.id = newId
          copy.name = `${src.name} copy`
          copy.frame = { ...src.frame, y: src.frame.y + src.frame.height + SCREEN_GAP }
          copy.variants = copy.variants.map((v) => ({ ...v, screenId: newId }))
          copy.variantGroups = copy.variantGroups.map((g) => ({ ...g, screenId: newId }))
          p.screens.push(copy)
        })
        return newId
      },

      startVariantGroup({ screenId, scope, prompt, count, source, remix }) {
        const groupId = newVariantGroupId()
        const variantIds = Array.from({ length: count }, () => newVariantId())
        mutate((p) => {
          const s = findScreen(p, screenId)
          if (!s) return
          const now = nowIso()
          variantIds.forEach((id, i) =>
            s.variants.push({
              id,
              screenId,
              label: `Variant ${i + 1}`,
              html: '',
              source: source(i),
              status: 'pending',
              createdAt: now,
            }),
          )
          s.variantGroups.push({
            id: groupId,
            screenId,
            scope,
            prompt,
            baseVariantId: s.currentVariantId,
            variantIds,
            status: 'generating',
            ...(remix ? { remix } : {}),
            createdAt: now,
          })
        })
        return { groupId, variantIds }
      },
      updateVariant: (screenId, variantId, patch) =>
        mutate((p) => {
          const v = findScreen(p, screenId)?.variants.find((x) => x.id === variantId)
          if (v) Object.assign(v, patch)
        }, 'skip'),
      setGroupStatus: (screenId, groupId, status) =>
        mutate(
          (p) => {
            const g = findScreen(p, screenId)?.variantGroups.find((x) => x.id === groupId)
            if (g) g.status = status
          },
          // Dismissing a group is a user action; generation status changes are not.
          status === 'cancelled' ? 'record' : 'skip',
        ),
      pickVariant: (screenId, groupId, variantId) =>
        mutate((p) => {
          const s = findScreen(p, screenId)
          const g = s?.variantGroups.find((x) => x.id === groupId)
          if (!s || !g) return
          g.status = 'resolved'
          g.chosenVariantId = variantId
          s.currentVariantId = variantId
        }),
      setCurrentVariant: (screenId, variantId) =>
        mutate((p) => {
          const s = findScreen(p, screenId)
          if (s) s.currentVariantId = variantId
        }),
      commitVariant(screenId, variant) {
        const id = newVariantId()
        mutate((p) => {
          const s = findScreen(p, screenId)
          if (!s) return
          const { script: own, ...rest } = variant
          const parentId =
            'parentVariantId' in variant.source ? variant.source.parentVariantId : undefined
          const inherited =
            own === undefined && isMicroflow(s)
              ? s.variants.find((v) => v.id === (parentId ?? s.currentVariantId))?.script
              : undefined
          const script = own === undefined ? inherited : own
          s.variants.push({
            ...rest,
            ...(script && isMicroflow(s) ? { script } : {}),
            id,
            screenId,
            status: 'ready',
            createdAt: nowIso(),
          })
          s.currentVariantId = id
        })
        return id
      },

      updateDesignSystem: (patch) =>
        mutate((p) => {
          Object.assign(p.designSystem, patch, { updatedAt: nowIso() })
        }),
      setTokens: (tokens) =>
        mutate(
          (p) => {
            p.designSystem.tokens = tokens
            p.designSystem.updatedAt = nowIso()
          },
          { coalesce: 'tokens' },
        ),
      addDesignSystem: (system) => mutate((p) => void (p.designSystems ??= []).push(system)),
      removeDesignSystem: (id) =>
        mutate((p) => {
          if (p.designSystems) p.designSystems = p.designSystems.filter((d) => d.id !== id)
        }),
      addDesignSystemGroup(group) {
        const id = newVariantGroupId()
        mutate(
          (p) => void p.designSystem.variantGroups.push({ ...group, id, createdAt: nowIso() }),
          'skip',
        )
        return id
      },
      updateDesignSystemGroup: (id, patch) =>
        mutate((p) => {
          const g = p.designSystem.variantGroups.find((x) => x.id === id)
          if (g) Object.assign(g, patch)
        }, 'skip'),

      addMessage(msg) {
        const id = newChatMessageId()
        mutate((p) => void p.chat.push({ ...msg, id, createdAt: nowIso() }), 'skip')
        return id
      },
      updateMessage: (id, patch) =>
        mutate((p) => {
          const m = p.chat.find((x) => x.id === id)
          if (m) Object.assign(m, patch)
        }, 'skip'),
    }
  }),
)

/** Convenience selectors. */
export const selectScreen = (id: ScreenId | null | undefined) => (s: ProjectState) =>
  id ? s.project?.screens.find((x) => x.id === id) : undefined

export function currentVariant(screen: Screen | undefined): Variant | undefined {
  if (!screen) return undefined
  return (
    screen.variants.find((v) => v.id === screen.currentVariantId) ??
    [...screen.variants].reverse().find((v) => v.status === 'ready')
  )
}

export type { ProjectId }
