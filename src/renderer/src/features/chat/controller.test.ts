import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AIRunner } from '@shared/ai/runner'
import { DEFAULT_SETTINGS } from '@shared/types'
import { applyVariant } from '../../state/generation'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { mockRunner } from '../interview/testing'
import { useChat } from './chat-store'
import { answerPageInterview, focusProducedGroup, sendChatMessage, stopChat } from './controller'

// Every AI call (chat, interviews and the real generation code) goes through this.
const ai = vi.hoisted(() => ({ impl: null as null | AIRunner }))
vi.mock('../../state/ai-runner', () => ({
  runAI: ((input, options) => ai.impl!(input, options)) as AIRunner,
}))

const chat = () => useProject.getState().project!.chat
const last = () => chat()[chat().length - 1]!
const screens = () => useProject.getState().project!.screens
const depth = (interviewDepth: typeof DEFAULT_SETTINGS.interviewDepth) =>
  useSettings.setState({ settings: { ...structuredClone(DEFAULT_SETTINGS), interviewDepth } })

beforeEach(() => {
  ai.impl = mockRunner()
  useChat.getState().reset()
  useUI.setState({ selectedElement: null, selectedScreenIds: [], interviewOpen: false })
  useProject.getState().newProject('Demo')
  depth('off')
})
afterEach(() => useChat.getState().reset())

describe('chat controller', () => {
  it('adds a page with variants straight away when interviews are off', async () => {
    await sendChatMessage('Add a pricing page')
    expect(screens()).toHaveLength(1)
    const s = screens()[0]!
    expect(s.name).toBe('Pricing')
    expect(s.variants.filter((v) => v.status === 'ready')).toHaveLength(3)
    expect(last().content).toMatch(/Here are \*\*3 variants\*\* of \*\*Pricing\*\*/)
    expect(last().producedGroupId).toBe(s.variantGroups[0]!.id)
    expect(useChat.getState().steps[last().id]!.every((st) => st.state === 'done')).toBe(true)
    expect(useChat.getState().turn).toBeNull()
  })

  it('Show variants reopens a closed set and selects its screen', async () => {
    await sendChatMessage('Add a pricing page')
    const s = screens()[0]!
    const groupId = last().producedGroupId!
    applyVariant(s.id, groupId, s.variants[0]!.id)
    expect(screens()[0]!.variantGroups[0]!.status).toBe('resolved')
    focusProducedGroup(groupId)
    expect(screens()[0]!.variantGroups[0]!.status).toBe('open')
    expect(screens()[0]!.currentVariantId).toBe(s.variants[0]!.id)
    expect(useUI.getState().selectedScreenIds).toEqual([s.id])
  })

  it('runs a short page interview before designing, then saves the brief', async () => {
    depth('standard')
    await sendChatMessage('Add a pricing page')
    expect(screens()).toHaveLength(0)
    const pending = useChat.getState().interview!
    expect(pending.name).toBe('Pricing')
    expect(last().questions?.length).toBeGreaterThan(0)
    const q = last().questions![0]!
    await answerPageInterview({ answers: { [q.id]: 'Get people to start a trial' } })
    // Quick page interviews stop after one round.
    expect(useChat.getState().interview).toBeNull()
    const s = screens()[0]!
    expect(s.name).toBe('Pricing')
    expect(s.brief?.purpose).toBe('Add a pricing page')
    expect(s.brief?.notes).toContain('Get people to start a trial')
    expect(s.variants.filter((v) => v.status === 'ready')).toHaveLength(3)
    const userAnswer = chat().find((m) => m.role === 'user' && m.content.includes('trial'))
    expect(userAnswer?.content).toContain(`**${q.question}**`)
  })

  it('takes a typed reply as the interview answer, and skip works', async () => {
    depth('deep')
    await sendChatMessage('create a checkout page')
    await sendChatMessage('Card and Apple Pay only')
    expect(chat().some((m) => m.role === 'user' && m.content === 'Card and Apple Pay only')).toBe(
      true,
    )
    if (useChat.getState().interview) await answerPageInterview({ skip: true })
    expect(screens()[0]!.name).toBe('Checkout')
    expect(screens()[0]!.brief?.notes).toContain('Card and Apple Pay only')
  })

  it('streams a reply and dispatches the action it contains', async () => {
    useProject.getState().addScreen({ name: 'Home' })
    const id = screens()[0]!.id
    const reply = `Here are some bolder takes.\n<action>{"kind":"screen-variants","screenId":"${id}","request":"bolder"}</action>`
    const deltas: string[] = []
    const mock = mockRunner()
    ai.impl = async (input, options) => {
      if (input.prompt.includes('<screen name=')) return mock(input, options)
      for (let i = 1; i <= reply.length; i += 20) {
        options?.onDelta?.(reply.slice(0, i))
        deltas.push(reply.slice(0, i))
      }
      return reply
    }
    await sendChatMessage('give me bolder options for the home page')
    const msgs = chat().filter((m) => m.role === 'assistant')
    expect(msgs[0]!.content).toBe('Here are some bolder takes.')
    expect(msgs[0]!.content).not.toContain('<action')
    expect(msgs[1]!.content).toMatch(/3 variants/)
    expect(screens()[0]!.variantGroups).toHaveLength(1)
    expect(deltas.length).toBeGreaterThan(3)
  })

  it('edits the selected element directly when the AI asks for an element edit', async () => {
    const screenId = useProject.getState().addScreen({ name: 'Home' })
    useProject.getState().commitVariant(screenId, {
      label: 'Base',
      html: '<main data-dv-id="el_root01"><h1 data-dv-id="el_head01">Hi</h1></main>',
      source: { kind: 'manual' },
    })
    const base = screens()[0]!.currentVariantId!
    useUI.setState({
      selectedElement: { screenId, variantId: base, elementId: 'el_head01' },
      selectedScreenIds: [screenId],
    })
    ai.impl = async (input) => {
      if (input.prompt.includes('<action>'))
        return 'Shorter heading coming up.<action>{"kind":"element-edit","request":"say Hello"}</action>'
      return JSON.stringify({ ops: [{ op: 'text', id: 'el_head01', value: 'Hello' }] })
    }
    await sendChatMessage('change the heading to Hello')
    const s = screens()[0]!
    expect(s.currentVariantId).not.toBe(base)
    const current = s.variants.find((v) => v.id === s.currentVariantId)!
    expect(current.html).toContain('>Hello</h1>')
    expect(current.source).toMatchObject({ kind: 'edit', parentVariantId: base })
    expect(last().content).toMatch(/Updated that element on \*\*Home\*\*|Heads up/)
  })

  it('passes attached images to the AI', async () => {
    let images: unknown
    ai.impl = async (input) => {
      images = input.images
      return 'Nice reference.'
    }
    await sendChatMessage('like this?', [
      { kind: 'image', dataUrl: 'data:image/png;base64,iVBORw0KGgo=', name: 'ref.png' },
    ])
    expect(images).toEqual([{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }])
    expect(chat()[0]!.attachments).toHaveLength(1)
    expect(last().content).toBe('Nice reference.')
  })

  it('passes reference images on to page generation', async () => {
    const mock = mockRunner()
    const seen: unknown[] = []
    ai.impl = async (input, options) => {
      if (input.prompt.includes('<action>'))
        return 'A page like that.<action>{"kind":"add-screen","name":"Pricing","request":"like the reference"}</action>'
      if (input.prompt.includes('<screen name=')) seen.push(input.images)
      return mock(input, options)
    }
    await sendChatMessage('make a pricing page like this', [
      { kind: 'image', dataUrl: 'data:image/png;base64,iVBORw0KGgo=', name: 'ref.png' },
    ])
    expect(screens()[0]!.name).toBe('Pricing')
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((x) => JSON.stringify(x).includes('iVBORw0KGgo='))).toBe(true)
  })

  it('stop cancels a direct screen edit', async () => {
    const screenId = useProject.getState().addScreen({ name: 'Home' })
    useProject.getState().commitVariant(screenId, {
      label: 'Base',
      html: '<main data-dv-id="el_root01">Hi</main>',
      source: { kind: 'manual' },
    })
    const base = screens()[0]!.currentVariantId
    ai.impl = (_input, options) =>
      new Promise((_, reject) =>
        options?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Cancelled', 'AbortError')),
        ),
      )
    useUI.setState({ selectedScreenIds: [screenId] })
    const p = sendChatMessage('/edit make it darker')
    await vi.waitFor(() => expect(useChat.getState().turn).not.toBeNull())
    stopChat()
    await p
    expect(last().content).toBe('Stopped.')
    expect(screens()[0]!.currentVariantId).toBe(base)
  })

  it('stop aborts the reply', async () => {
    ai.impl = (_input, options) =>
      new Promise((_, reject) => {
        options?.onDelta?.('Thinking about')
        options?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Cancelled', 'AbortError')),
        )
      })
    const p = sendChatMessage('hello there')
    await vi.waitFor(() => expect(useChat.getState().turn).not.toBeNull())
    stopChat()
    await p
    expect(last().status).toBe('done')
    expect(last().content).toMatch(/Stopped\.|…$/)
    expect(useChat.getState().turn).toBeNull()
  })

  it('stop cancels variant generation the turn started', async () => {
    const mock = mockRunner()
    ai.impl = (input, options) =>
      new Promise((resolve, reject) => {
        options?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Cancelled', 'AbortError')),
        )
        if (!input.prompt.includes('<screen name=')) void mock(input, options).then(resolve)
      })
    const p = sendChatMessage('Add a pricing page')
    await vi.waitFor(() => expect(screens()[0]?.variantGroups[0]?.status).toBe('generating'))
    stopChat()
    await p
    // generation.ts marks an all-cancelled group 'error' today; either way it is no longer running.
    expect(['cancelled', 'error']).toContain(screens()[0]!.variantGroups[0]!.status)
    expect(last().content).toMatch(/Stopped/)
    expect(last().status).toBe('done')
  })

  it('shows a helpful error when the AI fails', async () => {
    ai.impl = async () => {
      throw new Error('claude: not signed in')
    }
    await sendChatMessage('hi')
    expect(last().status).toBe('error')
    expect(last().content).toContain('not signed in')
  })

  it('handles slash commands locally', async () => {
    await sendChatMessage('/help')
    expect(last().content).toContain('/page')
    await sendChatMessage('/variants')
    expect(last().content).toMatch(/Select a screen or an element/)
    await sendChatMessage('/whatever')
    expect(last().content).toContain('/help')
    await sendChatMessage('/interview')
    expect(useUI.getState().interviewOpen).toBe(true)
    await sendChatMessage('/page Pricing: three plans')
    expect(screens()[0]!.name).toBe('Pricing')
  })

  it('ignores sends while a turn is running', async () => {
    let release: () => void = () => {}
    ai.impl = () => new Promise((r) => (release = () => r('ok')))
    const p = sendChatMessage('first')
    await vi.waitFor(() => expect(useChat.getState().turn).not.toBeNull())
    await sendChatMessage('second')
    release()
    await p
    expect(
      chat()
        .filter((m) => m.role === 'user')
        .map((m) => m.content),
    ).toEqual(['first'])
  })

  describe('page interview', () => {
    it('asks a second round at deep depth, then designs with both answers', async () => {
      depth('deep')
      await sendChatMessage('Add a pricing page')
      const q1 = last().questions![0]!
      await answerPageInterview({ answers: { [q1.id]: 'Northwind' } })
      expect(useChat.getState().interview).not.toBeNull()
      expect(last().content).toBe('A bit more:')
      const q2 = last().questions![0]!
      expect(q2.kind).toBe('multi')
      await answerPageInterview({ answers: { [q2.id]: ['Calm', 'Premium'] } })
      expect(useChat.getState().interview).toBeNull()
      const brief = screens()[0]!.brief!
      expect(brief.notes).toContain('Northwind')
      expect(brief.notes).toContain('Calm, Premium')
    })

    it('a slash command drops the pending interview', async () => {
      depth('standard')
      await sendChatMessage('Add a pricing page')
      expect(useChat.getState().interview).not.toBeNull()
      await sendChatMessage('/help')
      expect(useChat.getState().interview).toBeNull()
      expect(screens()).toHaveLength(0)
      expect(last().content).toContain('/page')
    })

    it('falls back to built-in page questions when the AI fails', async () => {
      depth('standard')
      const mock = mockRunner()
      ai.impl = async (input, options) => {
        if (input.prompt.includes('Asked so far')) throw new Error('offline')
        return mock(input, options)
      }
      await sendChatMessage('Add a pricing page')
      const qs = last().questions!
      expect(qs.map((q) => q.question)).toEqual([
        'What should the Pricing page get people to do?',
        'Which sections should it have?',
      ])
      expect(qs[1]!.options).toContain('Plan cards')
      await answerPageInterview({
        answers: { [qs[0]!.id]: 'Start a trial', [qs[1]!.id]: ['Plan cards', 'FAQ'] },
      })
      expect(screens()[0]!.brief).toMatchObject({
        purpose: 'Start a trial',
        sections: ['Plan cards', 'FAQ'],
      })
    })

    it('stop during an interview step ends the interview', async () => {
      depth('standard')
      ai.impl = (_input, options) =>
        new Promise((_, reject) =>
          options?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Cancelled', 'AbortError')),
          ),
        )
      const p = sendChatMessage('Add a pricing page')
      await vi.waitFor(() => expect(useChat.getState().turn).not.toBeNull())
      stopChat()
      await p
      expect(useChat.getState().interview).toBeNull()
      expect(last().content).toMatch(/Stopped/)
      expect(screens()).toHaveLength(0)
    })
  })
})
