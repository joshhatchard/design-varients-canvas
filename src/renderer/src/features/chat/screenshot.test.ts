import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AIRunner } from '@shared/ai/runner'
import { DEFAULT_SETTINGS } from '@shared/types'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { mockRunner } from '../interview/testing'
import { useChat } from './chat-store'
import { parseSlashCommand } from './commands'
import { screenshotToScreen, sendChatMessage, stopChat } from './controller'
import { SCREENSHOT_LABELS, isScreenshotRequest } from './screenshot'

const ai = vi.hoisted(() => ({ impl: null as null | AIRunner }))
vi.mock('../../state/ai-runner', () => ({
  runAI: ((input, options) => ai.impl!(input, options)) as AIRunner,
}))

const IMG = {
  kind: 'image' as const,
  dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  name: 'app.png',
}
const chat = () => useProject.getState().project!.chat
const last = () => chat()[chat().length - 1]!
const screens = () => useProject.getState().project!.screens

beforeEach(() => {
  ai.impl = mockRunner()
  useChat.getState().reset()
  useUI.setState({ selectedElement: null, selectedScreenIds: [] })
  useProject.getState().newProject('Demo')
  useSettings.setState({
    settings: { ...structuredClone(DEFAULT_SETTINGS), interviewDepth: 'off' },
  })
})

describe('screenshot to screen', () => {
  it('rebuilds an attached screenshot as a new screen with three versions', async () => {
    const seen: unknown[] = []
    const mock = mockRunner()
    ai.impl = (input, options) => {
      seen.push(input.images)
      return mock(input, options)
    }
    await sendChatMessage('turn this into a screen', [IMG])
    const s = screens()[0]!
    expect(s.name).toBe('Imported screen')
    expect(s.device).toBe('mobile')
    expect(s.frame.width).toBe(390)
    const versions = s.variants.filter((v) => v.status === 'ready')
    expect(versions.map((v) => v.label)).toEqual(SCREENSHOT_LABELS)
    expect(versions.every((v) => v.source.kind === 'import')).toBe(true)
    expect(s.variantGroups[0]!.status).toBe('open')
    expect(last().content).toMatch(
      /Here are 3 versions: close copy, in your design system and improved layout/,
    )
    expect(last().producedGroupId).toBe(s.variantGroups[0]!.id)
    expect(seen.every((x) => JSON.stringify(x).includes('iVBORw0KGgo='))).toBe(true)
  })

  it('/screenshot takes a name and changes, and needs an image', async () => {
    await sendChatMessage('/screenshot')
    expect(last().content).toMatch(/Attach or paste a screenshot/)
    await sendChatMessage('/screenshot checkout: skip the cookie banner', [IMG])
    expect(screens()[0]!.name).toBe('Checkout')
    expect(screens()[0]!.variantGroups[0]!.prompt).toBe('From a screenshot: skip the cookie banner')
  })

  it('makes one close copy when variants are set to 1', async () => {
    useSettings.setState({
      settings: { ...structuredClone(DEFAULT_SETTINGS), interviewDepth: 'off', variantCount: 1 },
    })
    await screenshotToScreen([IMG])
    expect(screens()[0]!.variants).toHaveLength(1)
    expect(last().content).toMatch(/close copy/)
    expect(chat()[0]!.content).toBe('Turn this screenshot into a screen.')
  })

  it('stop cancels the rebuild', async () => {
    ai.impl = (_input, options) =>
      new Promise((_, reject) =>
        options?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Cancelled', 'AbortError')),
        ),
      )
    const p = screenshotToScreen([IMG])
    await vi.waitFor(() => expect(screens()[0]?.variantGroups[0]?.status).toBe('generating'))
    stopChat()
    await p
    expect(screens()[0]!.variantGroups[0]!.status).toBe('cancelled')
    expect(last().content).toMatch(/Stopped/)
  })

  it('says so when nothing comes back', async () => {
    ai.impl = async () => 'Sorry, I cannot help with that.'
    await screenshotToScreen([IMG])
    expect(last().status).toBe('error')
    expect(last().content).toMatch(/couldn’t rebuild/)
  })
})

describe('screenshot requests', () => {
  it.each([
    'turn this into a screen',
    'Recreate this',
    'convert this screenshot into an editable design',
    'rebuild it as a page',
  ])('matches %s', (t) => expect(isScreenshotRequest(t)).toBe(true))
  it.each(['make a pricing page like this', 'what colours are these?', 'add a pricing page'])(
    'ignores %s',
    (t) => expect(isScreenshotRequest(t)).toBe(false),
  )
  it('parses /screenshot', () => {
    expect(parseSlashCommand('/screenshot')).toEqual({ kind: 'screenshot', name: '', request: '' })
    expect(parseSlashCommand('/screenshot sign up: dark mode')).toEqual({
      kind: 'screenshot',
      name: 'Sign up',
      request: 'dark mode',
    })
  })
})
