import { create } from 'zustand'
import { proposeDesignSystems, type DesignSystemOption } from '@shared/ai/engine'
import { normalizeTokens } from '@shared/design-system/normalize'
import { getPreset } from '@shared/design-system/presets'
import type {
  DesignBrief,
  DesignGuideline,
  DesignSystem,
  DesignTokens,
  ProjectId,
} from '@shared/types'
import { runAI } from '../../../state/ai-runner'
import { useUI } from '../../../state/ui-store'

/**
 * State of the home screen's design-system flow:
 *   list → pick (3 AI options) → tune (live preview + a few controls) → save.
 * Opening an existing system goes straight to tune. Kept outside ProjectHome
 * so other home pages (Recents) can route into it.
 */

export type PickerView = 'list' | 'pick' | 'tune'

export interface PickerOption extends DesignSystemOption {
  id: string
}

/** Where the system being tuned came from, which decides what Save does. */
export type TuneOrigin =
  | { kind: 'library'; system: DesignSystem }
  | { kind: 'new'; brief?: Partial<DesignBrief> }
  | {
      kind: 'existing'
      projectIds: ProjectId[]
      brief?: Partial<DesignBrief>
      guidelines: DesignGuideline[]
    }

export interface TuneDraft {
  name: string
  /** Name when tuning started (an unchanged name isn't written back). */
  originalName: string
  tokens: DesignTokens
  /** Tokens when tuning started, for "Reset". */
  original: DesignTokens
  origin: TuneOrigin
}

interface PickerState {
  view: PickerView
  prompt: string
  status: 'idle' | 'generating' | 'ready' | 'error'
  options: PickerOption[]
  error: string | null
  draft: TuneDraft | null

  /** Start a new system: the picker, with an optional prompt waiting. */
  startNew(prompt?: string): void
  setPrompt(prompt: string): void
  /** Ask the AI for 3 options for the current prompt. */
  generate(): Promise<void>
  /** Option → fine-tune. */
  choose(id: string): void
  /** A built-in preset → fine-tune (works without an AI engine). */
  choosePreset(id: string): void
  /** Existing system → fine-tune; Save then updates the projects that use it. */
  openExisting(args: {
    name: string
    tokens: DesignTokens
    projectIds: ProjectId[]
    guidelines: DesignGuideline[]
    brief?: Partial<DesignBrief>
  }): void
  openSaved(system: DesignSystem): void
  updateDraft(edit: (tokens: DesignTokens) => DesignTokens): void
  rename(name: string): void
  resetDraft(): void
  /** Back to the picker's options (new systems) or the list. */
  back(): void
  close(): void
}

let controller: AbortController | null = null
let seq = 0

function stopGenerating() {
  controller?.abort()
  controller = null
}

export const usePicker = create<PickerState>()((set, get) => ({
  view: 'list',
  prompt: '',
  status: 'idle',
  options: [],
  error: null,
  draft: null,

  startNew(prompt = '') {
    stopGenerating()
    set({ view: 'pick', prompt, status: 'idle', options: [], error: null, draft: null })
  },
  setPrompt: (prompt) => set({ prompt }),

  async generate() {
    stopGenerating()
    const ctrl = new AbortController()
    controller = ctrl
    set({ status: 'generating', options: [], error: null })
    try {
      const out = await proposeDesignSystems({
        runner: runAI,
        request: get().prompt,
        count: 3,
        signal: ctrl.signal,
      })
      if (ctrl.signal.aborted) return
      set({
        status: 'ready',
        options: out.map((o) => ({ ...o, id: `opt_${++seq}` })),
      })
    } catch (e) {
      if (ctrl.signal.aborted) return
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
    } finally {
      if (controller === ctrl) controller = null
    }
  },

  choose(id) {
    const o = get().options.find((x) => x.id === id)
    if (!o) return
    const tokens = normalizeTokens(o.tokens)
    set({
      view: 'tune',
      draft: {
        name: o.label,
        originalName: o.label,
        tokens,
        original: tokens,
        origin: { kind: 'new', brief: get().prompt ? { productDescription: get().prompt } : {} },
      },
    })
  },

  choosePreset(id) {
    const p = getPreset(id)
    if (!p) return
    stopGenerating()
    const tokens = normalizeTokens(p.tokens)
    set({
      view: 'tune',
      status: get().status === 'generating' ? 'idle' : get().status,
      draft: {
        name: p.name,
        originalName: p.name,
        tokens,
        original: tokens,
        origin: { kind: 'new' },
      },
    })
  },

  openExisting({ name, tokens, projectIds, brief, guidelines }) {
    stopGenerating()
    const t = normalizeTokens(tokens)
    set({
      view: 'tune',
      options: [],
      status: 'idle',
      error: null,
      draft: {
        name,
        originalName: name,
        tokens: t,
        original: t,
        origin: { kind: 'existing', projectIds, brief, guidelines },
      },
    })
  },

  openSaved(system) {
    stopGenerating()
    const tokens = normalizeTokens(system.tokens)
    set({
      view: 'tune',
      draft: {
        name: system.name,
        originalName: system.name,
        tokens,
        original: tokens,
        origin: { kind: 'library', system },
      },
    })
  },

  updateDraft(edit) {
    const d = get().draft
    if (!d) return
    set({ draft: { ...d, tokens: normalizeTokens(edit(structuredClone(d.tokens)), d.tokens) } })
  },
  rename(name) {
    const d = get().draft
    if (d) set({ draft: { ...d, name } })
  },
  resetDraft() {
    const d = get().draft
    if (d) set({ draft: { ...d, tokens: d.original } })
  },

  back() {
    const s = get()
    if (s.view === 'tune' && s.draft?.origin.kind === 'new') set({ view: 'pick', draft: null })
    else get().close()
  },
  close() {
    stopGenerating()
    set({ view: 'list', status: 'idle', options: [], error: null, draft: null, prompt: '' })
  },
}))

/** From anywhere on home: show the Design systems page and start a new system. */
export function startNewDesignSystem(prompt?: string): void {
  usePicker.getState().startNew(prompt)
  useUI.getState().setHomeSection('systems')
}

/** From anywhere on home: open a system in the fine-tune view. */
export function openDesignSystemOnHome(args: Parameters<PickerState['openExisting']>[0]): void {
  usePicker.getState().openExisting(args)
  useUI.getState().setHomeSection('systems')
}
