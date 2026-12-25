import { create } from 'zustand'
import type { ChatAttachment, ChatMessageId, ScreenId } from '@shared/types'
import type { InterviewSession } from '../interview/session'

/**
 * Ephemeral chat state that isn't part of the saved document: the running
 * turn (for the stop button), progress steps per assistant message, and a
 * per-page interview waiting for answers.
 */

export interface ChatStep {
  label: string
  state: 'pending' | 'active' | 'done' | 'error'
}

export interface PendingPageInterview {
  session: InterviewSession
  /** Assistant message that holds the current questions. */
  messageId: ChatMessageId
  name: string
  request: string
  attachments: ChatAttachment[]
}

export interface ActiveTurn {
  controller: AbortController
  /** Screens this turn started generating on, so Stop can cancel them. */
  screenIds: Set<ScreenId>
  replyId?: ChatMessageId
}

interface ChatState {
  turn: ActiveTurn | null
  steps: Record<ChatMessageId, ChatStep[]>
  interview: PendingPageInterview | null
  setTurn(turn: ActiveTurn | null): void
  setSteps(id: ChatMessageId, steps: ChatStep[]): void
  /** Mark step `index` active, earlier ones done. */
  advanceStep(id: ChatMessageId, index: number): void
  finishSteps(id: ChatMessageId, state?: 'done' | 'error'): void
  setInterview(i: PendingPageInterview | null): void
  reset(): void
}

export const useChat = create<ChatState>()((set) => ({
  turn: null,
  steps: {},
  interview: null,
  setTurn: (turn) => set({ turn }),
  setSteps: (id, steps) => set((s) => ({ steps: { ...s.steps, [id]: steps } })),
  advanceStep: (id, index) =>
    set((s) => {
      const steps = s.steps[id]
      if (!steps) return s
      return {
        steps: {
          ...s.steps,
          [id]: steps.map((st, i) => ({
            ...st,
            state: i < index ? 'done' : i === index ? 'active' : 'pending',
          })),
        },
      }
    }),
  finishSteps: (id, state = 'done') =>
    set((s) => {
      const steps = s.steps[id]
      if (!steps) return s
      return {
        steps: {
          ...s.steps,
          [id]: steps.map((st): ChatStep => {
            if (state === 'done') return { ...st, state: 'done' }
            return st.state === 'active' ? { ...st, state: 'error' } : st
          }),
        },
      }
    }),
  setInterview: (interview) => set({ interview }),
  reset: () => set({ turn: null, steps: {}, interview: null }),
}))
