/**
 * ID conventions. Every persistent entity carries a prefixed, URL-safe id so a
 * stray id in a log or prompt says what it points at.
 *
 *   prj_  project        scr_  screen        var_  variant
 *   grp_  variant group  ds_   design system  msg_  chat message
 *   el_   element (inside generated screen HTML, via data-dv-id)
 */
export type ProjectId = `prj_${string}`
export type ScreenId = `scr_${string}`
export type VariantId = `var_${string}`
export type VariantGroupId = `grp_${string}`
export type DesignSystemId = `ds_${string}`
export type ChatMessageId = `msg_${string}`
export type ElementId = `el_${string}`
export type NoteId = `note_${string}`

export type IsoDate = string
