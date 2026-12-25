import type { ChatMessageId, ElementId, IsoDate, ScreenId, VariantGroupId } from './ids'

export type ChatRole = 'user' | 'assistant' | 'system'

/** What the chat message was about, so the AI and the UI can link back. */
export type ChatContext =
  | { kind: 'project' }
  | { kind: 'screen'; screenId: ScreenId }
  | { kind: 'element'; screenId: ScreenId; elementId: ElementId }
  | { kind: 'design-system' }

export interface ChatAttachment {
  kind: 'image'
  /** data: URL */
  dataUrl: string
  name?: string
}

/** Structured interview question the assistant can ask (rendered as chips / inputs). */
export interface InterviewQuestion {
  id: string
  question: string
  kind: 'text' | 'single' | 'multi' | 'color' | 'font'
  options?: string[]
  placeholder?: string
  /** Suggested default the user can accept with one tap. */
  suggestion?: string
}

export interface ChatMessage {
  id: ChatMessageId
  role: ChatRole
  content: string
  context: ChatContext
  attachments?: ChatAttachment[]
  /** Questions the assistant is asking in this turn. */
  questions?: InterviewQuestion[]
  /** Variant group this turn produced, for "jump to variants". */
  producedGroupId?: VariantGroupId
  status?: 'streaming' | 'done' | 'error'
  createdAt: IsoDate
}
