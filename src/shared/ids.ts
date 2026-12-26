import { customAlphabet } from 'nanoid'
import type {
  ChatMessageId,
  DesignSystemId,
  ElementId,
  NoteId,
  ProjectId,
  ScreenId,
  VariantGroupId,
  VariantId,
} from './types/ids'

const nano = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 10)
const short = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 6)

export const newProjectId = (): ProjectId => `prj_${nano()}`
export const newScreenId = (): ScreenId => `scr_${nano()}`
export const newVariantId = (): VariantId => `var_${nano()}`
export const newVariantGroupId = (): VariantGroupId => `grp_${nano()}`
export const newDesignSystemId = (): DesignSystemId => `ds_${nano()}`
export const newChatMessageId = (): ChatMessageId => `msg_${nano()}`
/** Element ids are short: they appear many times in prompts. */
export const newElementId = (): ElementId => `el_${short()}`
export const newNoteId = (): NoteId => `note_${nano()}`

export const nowIso = (): string => new Date().toISOString()
