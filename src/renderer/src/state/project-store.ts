import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { createDesignSystem } from '@shared/design-system/defaults'
import {
  newChatMessageId,
  newProjectId,
  newScreenId,
  newVariantGroupId,
  newVariantId,
  nowIso,
} from '@shared/ids'
import type {
  CanvasViewport,
  ChatMessage,
  DesignSystem,
  DesignSystemVariantGroup,
  DesignTokens,
  DevicePreset,
  PageBrief,
  Project,
  ProjectId,
  Screen,
  ScreenId,
  Variant,
  VariantGroup,
  VariantGroupId,
  VariantId,
  VariantScope,
  VariantSource,
} from '@shared/types'
import { DEVICE_SIZES, PROJECT_SCHEMA_VERSION } from '@shared/types'

/**
 * The open project document and every mutation on it. Features read with
 * selectors (`useProject(s => ...)`) and mutate only through these actions so
 * autosave and undo (TODO) see every change.
 */
export interface ProjectState {
  project: Project | null
  dirty: boolean

  newProject(name?: string): Project
  load(project: Project): void
  close(): void
  rename(name: string): void
  markOnboarded(): void
  setViewport(v: CanvasViewport): void

  addScreen(args: {
    name: string
    device?: DevicePreset
    brief?: PageBrief
    at?: { x: number; y: number }
  }): ScreenId
  updateScreen(
    id: ScreenId,
    patch: Partial<Pick<Screen, 'name' | 'device' | 'frame' | 'brief'>>,
  ): void
  removeScreen(id: ScreenId): void
  duplicateScreen(id: ScreenId): ScreenId | null

  /** Creates a group with `count` pending variants; returns their ids. */
  startVariantGroup(args: {
    screenId: ScreenId
    scope: VariantScope
    prompt: string
    count: number
    source: (index: number) => VariantSource
  }): { groupId: VariantGroupId; variantIds: VariantId[] }
  updateVariant(
    screenId: ScreenId,
    variantId: VariantId,
    patch: Partial<Omit<Variant, 'id' | 'screenId'>>,
  ): void
  setGroupStatus(screenId: ScreenId, groupId: VariantGroupId, status: VariantGroup['status']): void
  pickVariant(screenId: ScreenId, groupId: VariantGroupId, variantId: VariantId): void
  setCurrentVariant(screenId: ScreenId, variantId: VariantId): void
  /** Adds a ready variant and makes it current (manual edits, direct AI edits). */
  commitVariant(
    screenId: ScreenId,
    variant: Omit<Variant, 'id' | 'screenId' | 'createdAt' | 'status'>,
  ): VariantId

  updateDesignSystem(patch: Partial<Pick<DesignSystem, 'name' | 'brief' | 'guidelines'>>): void
  setTokens(tokens: DesignTokens): void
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
    viewport: { x: -80, y: -80, zoom: 0.5 },
    createdAt: now,
    updatedAt: now,
  }
}

const SCREEN_GAP = 160

export const useProject = create<ProjectState>()(
  immer((set, get) => {
    /** Mutate the open project; bumps updatedAt and marks dirty. */
    const mutate = (fn: (p: Project) => void) =>
      set((s) => {
        if (!s.project) return
        fn(s.project)
        s.project.updatedAt = nowIso()
        s.dirty = true
      })
    const findScreen = (p: Project, id: ScreenId) => p.screens.find((s) => s.id === id)

    return {
      project: null,
      dirty: false,

      newProject(name) {
        const p = createEmptyProject(name)
        set({ project: p, dirty: true })
        return p
      },
      load: (project) => set({ project, dirty: false }),
      close: () => set({ project: null, dirty: false }),
      rename: (name) => mutate((p) => void (p.name = name)),
      markOnboarded: () => mutate((p) => void (p.onboarded = true)),
      setViewport: (v) =>
        set((s) => {
          if (s.project) s.project.viewport = v
        }),

      addScreen({ name, device, brief, at }) {
        const id = newScreenId()
        mutate((p) => {
          const d = device ?? 'desktop'
          const size = DEVICE_SIZES[d]
          const last = p.screens[p.screens.length - 1]
          const x = at?.x ?? (last ? last.frame.x + last.frame.width + SCREEN_GAP : 0)
          const y = at?.y ?? (last ? last.frame.y : 0)
          const now = nowIso()
          p.screens.push({
            id,
            name,
            device: d,
            frame: { x, y, ...size },
            brief,
            variants: [],
            variantGroups: [],
            createdAt: now,
            updatedAt: now,
          })
        })
        return id
      },
      updateScreen: (id, patch) =>
        mutate((p) => {
          const s = findScreen(p, id)
          if (s) Object.assign(s, patch, { updatedAt: nowIso() })
        }),
      removeScreen: (id) => mutate((p) => void (p.screens = p.screens.filter((s) => s.id !== id))),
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

      startVariantGroup({ screenId, scope, prompt, count, source }) {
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
            createdAt: now,
          })
        })
        return { groupId, variantIds }
      },
      updateVariant: (screenId, variantId, patch) =>
        mutate((p) => {
          const v = findScreen(p, screenId)?.variants.find((x) => x.id === variantId)
          if (v) Object.assign(v, patch)
        }),
      setGroupStatus: (screenId, groupId, status) =>
        mutate((p) => {
          const g = findScreen(p, screenId)?.variantGroups.find((x) => x.id === groupId)
          if (g) g.status = status
        }),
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
          s.variants.push({ ...variant, id, screenId, status: 'ready', createdAt: nowIso() })
          s.currentVariantId = id
        })
        return id
      },

      updateDesignSystem: (patch) =>
        mutate((p) => {
          Object.assign(p.designSystem, patch, { updatedAt: nowIso() })
        }),
      setTokens: (tokens) =>
        mutate((p) => {
          p.designSystem.tokens = tokens
          p.designSystem.updatedAt = nowIso()
        }),
      addDesignSystemGroup(group) {
        const id = newVariantGroupId()
        mutate((p) => void p.designSystem.variantGroups.push({ ...group, id, createdAt: nowIso() }))
        return id
      },
      updateDesignSystemGroup: (id, patch) =>
        mutate((p) => {
          const g = p.designSystem.variantGroups.find((x) => x.id === id)
          if (g) Object.assign(g, patch)
        }),

      addMessage(msg) {
        const id = newChatMessageId()
        mutate((p) => void p.chat.push({ ...msg, id, createdAt: nowIso() }))
        return id
      },
      updateMessage: (id, patch) =>
        mutate((p) => {
          const m = p.chat.find((x) => x.id === id)
          if (m) Object.assign(m, patch)
        }),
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
