import { preferExtend, type ChatIntent } from '@shared/ai/engine'
import { describeElement } from '@shared/html/element-ids'
import type {
  ChatAttachment,
  ChatContext,
  ChatMessage,
  ChatMessageId,
  PageBrief,
  ScreenId,
  TokenSection,
  VariantGroupId,
} from '@shared/types'
import { emit } from '../../lib/event-bus'
import { runAI } from '../../state/ai-runner'
import {
  cancelGroup,
  editElement,
  editScreen,
  extendScreenVariants,
  generateDesignSystemVariants,
  generateElementVariants,
  generateScreenVariants,
  getVariantCount,
  tryMicroflowWays,
} from '../../state/generation'
import { isMicroflow } from '@shared/types'
import { isBlankPage } from '@shared/html/edit'
import { useCanvas } from '../canvas/canvas-store'
import { createMicroflow } from '../canvas/edit-actions'
import { currentVariant, useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { showGroup } from '../variants/actions'
import { toPageBrief } from '../interview/briefs'
import {
  advance,
  answerFreeform,
  answerQuestions,
  createSession,
  engineDepth,
  skipRest,
  type AnswerValue,
  type InterviewSession,
} from '../interview/session'
import { toImageInput } from './attachments'
import { useChat, type ChatStep } from './chat-store'
import { detectPageRequest, helpText, parseSlashCommand } from './commands'
import { SCREENSHOT_LABELS, importScreenshot, isScreenshotRequest } from './screenshot'
import { chatTurnPrompt, parseTurn, visibleReply } from './turn'

/**
 * Chat orchestration. The panel calls these; they record messages, run the AI
 * (one streaming call per turn), run per-page interviews, and hand real work
 * to state/generation.ts. Stop aborts the turn and cancels any variant groups
 * the turn started.
 */

// ── helpers ────────────────────────────────────────────────────────────────

const STREAM_THROTTLE_MS = 60

const project = () => {
  const p = useProject.getState().project
  if (!p) throw new Error('No project open')
  return p
}
const variantCount = getVariantCount
const isAbort = (e: unknown, signal?: AbortSignal) =>
  signal?.aborted ||
  (e instanceof Error && e.name === 'AbortError') ||
  (e instanceof DOMException && e.name === 'AbortError')

function say(
  content: string,
  extra: Partial<Omit<ChatMessage, 'id' | 'createdAt' | 'role' | 'content'>> = {},
): ChatMessageId {
  return useProject.getState().addMessage({
    role: 'assistant',
    content,
    context: { kind: 'project' },
    status: 'done',
    ...extra,
  })
}

function update(id: ChatMessageId, patch: Partial<ChatMessage>): void {
  useProject.getState().updateMessage(id, patch)
}

function selection(): { context: ChatContext; description: string; screenId?: ScreenId } {
  const sel = useUI.getState().selectedElement
  const ids = useUI.getState().selectedScreenIds
  const screen = project().screens.find((s) => s.id === (sel?.screenId ?? ids[0]))
  if (sel && screen) {
    const desc = describeElement(currentVariant(screen)?.html ?? '', sel.elementId) ?? ''
    return {
      context: { kind: 'element', screenId: sel.screenId, elementId: sel.elementId },
      description: `element ${sel.elementId} (${desc}) on screen "${screen.name}" (${screen.id})`,
      screenId: screen.id,
    }
  }
  if (screen)
    return {
      context: { kind: 'screen', screenId: screen.id },
      description: `screen "${screen.name}" (${screen.id})`,
      screenId: screen.id,
    }
  return { context: { kind: 'project' }, description: '' }
}

function beginTurn(replyId?: ChatMessageId) {
  const turn = { controller: new AbortController(), screenIds: new Set<ScreenId>(), replyId }
  useChat.getState().setTurn(turn)
  return turn
}

function endTurn(turn: ReturnType<typeof beginTurn>) {
  if (useChat.getState().turn === turn) useChat.getState().setTurn(null)
}

function steps(id: ChatMessageId, labels: string[]) {
  useChat.getState().setSteps(
    id,
    labels.map<ChatStep>((label, i) => ({ label, state: i === 0 ? 'active' : 'pending' })),
  )
}

export function isBusy(): boolean {
  return !!useChat.getState().turn
}

// ── entry points ───────────────────────────────────────────────────────────

/** Send what the user typed (and any images). */
export async function sendChatMessage(
  text: string,
  attachments: ChatAttachment[] = [],
): Promise<void> {
  const t = text.trim()
  if ((!t && !attachments.length) || isBusy() || !useProject.getState().project) return

  const pending = useChat.getState().interview
  if (pending && !t.startsWith('/')) return answerPageInterview({ text: t })
  if (pending) useChat.getState().setInterview(null)

  const sel = selection()
  useProject.getState().addMessage({
    role: 'user',
    content: t,
    context: sel.context,
    attachments: attachments.length ? attachments : undefined,
  })

  const cmd = t.startsWith('/') ? parseSlashCommand(t) : null
  if (cmd) return runCommand(cmd, attachments)

  if (attachments.length && isScreenshotRequest(t)) return runScreenshot(attachments)

  // With images, let the AI see them first: it folds a description into the request.
  const page = attachments.length ? null : detectPageRequest(t)
  if (page) return startPage(page.name, page.request, attachments)

  return runTurn(t, attachments, sel.description)
}

/** Stop whatever the chat is doing: the AI reply, an interview step, or variant generation. */
export function stopChat(): void {
  const turn = useChat.getState().turn
  if (!turn) return
  turn.controller.abort()
  const p = useProject.getState().project
  for (const screenId of turn.screenIds) {
    p?.screens
      .find((s) => s.id === screenId)
      ?.variantGroups.filter((g) => g.status === 'generating')
      .forEach((g) => cancelGroup(g.id))
  }
}

/** Answer the pending per-page interview: chips/fields, a typed reply, or skip. */
export async function answerPageInterview(
  input: { answers: Record<string, AnswerValue> } | { text: string } | { skip: true },
): Promise<void> {
  const pending = useChat.getState().interview
  if (!pending || isBusy()) return
  let session: InterviewSession = pending.session
  if ('skip' in input) {
    session = skipRest(session)
    useProject.getState().addMessage({
      role: 'user',
      content: 'Skip the questions and design it.',
      context: { kind: 'project' },
    })
  } else if ('text' in input) {
    session = answerFreeform(session, input.text)
    useProject
      .getState()
      .addMessage({ role: 'user', content: input.text, context: { kind: 'project' } })
  } else {
    session = answerQuestions(session, input.answers)
    const answered = session.transcript.slice(-pending.session.questions.length)
    useProject.getState().addMessage({
      role: 'user',
      content: answered
        .map((a) => {
          // Indented, so the answer gets its own line inside the question's list item.
          const answer = (a.answer || '(no preference)').replace(/\s*\n\s*/g, '\n  ')
          return `- **${a.question}**\n  ${answer}`
        })
        .join('\n'),
      context: { kind: 'project' },
    })
  }
  useChat.getState().setInterview(null)
  await continuePageInterview({ ...pending, session })
}

// ── commands ───────────────────────────────────────────────────────────────

async function runCommand(
  cmd: NonNullable<ReturnType<typeof parseSlashCommand>>,
  attachments: ChatAttachment[],
): Promise<void> {
  switch (cmd.kind) {
    case 'help':
      say(helpText())
      return
    case 'screenshot':
      if (!attachments.length) {
        say('Attach or paste a screenshot with the command, or use the screenshot button.')
        return
      }
      return runScreenshot(attachments, cmd.name, cmd.request)
    case 'interview':
      useUI.getState().setInterviewOpen(true)
      say('Opening the project interview.')
      return
    case 'unknown':
      say(`I don’t know \`/${cmd.command}\` yet. Type \`/help\` to see what I can do.`)
      return
    case 'add-page':
      return startPage(cmd.name, cmd.request, attachments)
    case 'variants': {
      const sel = useUI.getState().selectedElement
      const screenId = selection().screenId
      if (sel) return dispatch({ kind: 'element-variants', request: cmd.request })
      if (screenId)
        return dispatch({
          kind: 'screen-variants',
          screenId,
          request: cmd.request || 'Fresh alternatives',
        })
      say('Select a screen or an element on the canvas first, then ask for variants.')
      return
    }
    case 'edit': {
      const screenId = selection().screenId
      if (!screenId) {
        say('Select the screen you want to change first.')
        return
      }
      return dispatch({ kind: 'edit-screen', screenId, request: cmd.request })
    }
    case 'system':
      return dispatch({ kind: 'design-system', section: cmd.section, request: cmd.request })
    case 'microflow':
      return runMicroflowCommand(cmd.request)
  }
}

/**
 * /flow: with a microflow selected, 3 ways to do its interaction; otherwise a
 * new microflow from the description, or the template picker with none.
 */
async function runMicroflowCommand(request: string): Promise<void> {
  const screen = project().screens.find((s) => s.id === selection().screenId)
  const html = currentVariant(screen)?.html
  if (screen && isMicroflow(screen) && html && !isBlankPage(html))
    return runGeneration(
      `Trying 3 ways for **${screen.name}**.`,
      ['Designing 3 interactions'],
      screen.id,
      (msgId, signal) =>
        tryMicroflowWays(screen.id, request, { signal }).then((id) =>
          id ? finishGroup(msgId, screen.id, screen.name)(id) : undefined,
        ),
    )
  if (!request) {
    useCanvas.getState().setFlowPicker(true)
    say('Pick a starting microflow, or describe one with `/flow <what it does>`.')
    return
  }
  const id =
    screen && isMicroflow(screen) && (!html || isBlankPage(html))
      ? screen.id
      : createMicroflow(null)
  if (!id) return
  const name = project().screens.find((s) => s.id === id)!.name
  return runGeneration(
    `Making **${name}**: ${request}`,
    [`Designing ${variantCount()} microflows`],
    id,
    (msgId, signal) =>
      generateScreenVariants(id, request, { signal }).then(finishGroup(msgId, id, name)),
  )
}

// ── AI turn ────────────────────────────────────────────────────────────────

async function runTurn(text: string, attachments: ChatAttachment[], selDesc: string) {
  const replyId = say('', { status: 'streaming' })
  const turn = beginTurn(replyId)
  const images = attachments.map(toImageInput).filter((x) => !!x)
  let last = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let latest = ''
  const flush = () => {
    timer = undefined
    last = Date.now()
    update(replyId, { content: visibleReply(latest) })
  }
  let action: ChatIntent | null = null
  try {
    const p = project()
    const raw = await runAI(
      {
        ...chatTurnPrompt({
          project: p,
          history: p.chat.filter((m) => m.id !== replyId).slice(0, -1),
          message: text,
          selection: selDesc,
          imageCount: images.length,
        }),
        images: images.length ? images : undefined,
      },
      {
        signal: turn.controller.signal,
        onDelta: (soFar) => {
          latest = soFar
          if (timer) return
          const wait = Math.max(0, STREAM_THROTTLE_MS - (Date.now() - last))
          timer = setTimeout(flush, wait)
        },
      },
    )
    clearTimeout(timer)
    const parsed = parseTurn(raw)
    action = parsed.action ? preferExtend(parsed.action, project()) : null
    update(replyId, {
      content: parsed.reply || (action ? actionPreface(action) : 'Done.'),
      status: 'done',
    })
  } catch (e) {
    clearTimeout(timer)
    const shown = visibleReply(latest)
    if (isAbort(e, turn.controller.signal))
      update(replyId, { content: shown ? `${shown} …` : 'Stopped.', status: 'done' })
    else
      update(replyId, {
        content: `I couldn’t reach the AI. ${e instanceof Error ? e.message : String(e)}`,
        status: 'error',
      })
  } finally {
    endTurn(turn)
  }
  if (action) await dispatch(action, attachments)
}

function actionPreface(a: ChatIntent): string {
  switch (a.kind) {
    case 'add-screen':
      return `I’ll add a **${a.name}** page.`
    case 'screen-variants':
    case 'element-variants':
      return `I’ll make ${variantCount()} options.`
    case 'extend-screen':
      return `I’ll add those sections, with ${variantCount()} options to pick from.`
    case 'edit-screen':
    case 'element-edit':
      return 'I’ll make that change.'
    case 'design-system':
      return 'I’ll explore design system options.'
    case 'reply':
      return a.text
  }
}

/** Run an action (from the AI or a slash command). */
async function dispatch(a: ChatIntent, attachments: ChatAttachment[] = []): Promise<void> {
  const images = attachments.map(toImageInput).filter((x) => !!x)
  const opts = (signal: AbortSignal) => ({ signal, images: images.length ? images : undefined })
  switch (a.kind) {
    case 'add-screen':
      return startPage(a.name, a.request || a.name, attachments)
    case 'screen-variants': {
      const screen = project().screens.find((s) => s.id === a.screenId)
      if (!screen) {
        say('I couldn’t find that screen. Select it on the canvas and ask again.')
        return
      }
      // A microflow with content gets 3 ways to do its interaction (generation.ts).
      const html = currentVariant(screen)?.html
      const ways = isMicroflow(screen) && !!html && !isBlankPage(html)
      return runGeneration(
        ways
          ? `Trying 3 ways for **${screen.name}**.`
          : `Making ${variantCount()} variants of **${screen.name}**.`,
        [ways ? 'Designing 3 interactions' : `Designing ${variantCount()} variants`],
        screen.id,
        (msgId, signal) =>
          generateScreenVariants(screen.id, a.request, opts(signal)).then(
            finishGroup(msgId, screen.id, screen.name),
          ),
      )
    }
    case 'extend-screen': {
      const screen = project().screens.find((s) => s.id === a.screenId)
      if (!screen) {
        say('I couldn’t find that screen. Select it on the canvas and ask again.')
        return
      }
      return runGeneration(
        `Adding to **${screen.name}**: ${variantCount()} options for the new sections. The rest of the page stays as it is.`,
        [`Designing ${variantCount()} options for the new sections`],
        screen.id,
        (msgId, signal) =>
          extendScreenVariants(screen.id, a.request, opts(signal)).then(
            finishGroup(msgId, screen.id, screen.name),
          ),
      )
    }
    case 'element-edit': {
      const sel = useUI.getState().selectedElement
      if (!sel) {
        say('Select an element on the canvas first, then ask again.')
        return
      }
      const screenName = project().screens.find((x) => x.id === sel.screenId)?.name
      return runGeneration(
        'Changing that element.',
        ['Editing the element'],
        sel.screenId,
        async (msgId, signal) => {
          const id = await editElement(sel.screenId, sel.elementId, a.request, opts(signal))
          if (signal.aborted) return
          update(msgId, {
            content: id
              ? `Updated that element on **${screenName ?? 'the screen'}**.`
              : 'I couldn’t find that element any more. Select it again and retry.',
          })
        },
      )
    }
    case 'element-variants': {
      const sel = useUI.getState().selectedElement
      if (!sel) {
        say('Select an element on the canvas first, then ask again.')
        return
      }
      return runGeneration(
        `Making ${variantCount()} options for that element.`,
        [`Designing ${variantCount()} options`],
        sel.screenId,
        (msgId, signal) =>
          generateElementVariants(sel.screenId, sel.elementId, a.request, opts(signal)).then((g) =>
            g ? finishGroup(msgId, sel.screenId, 'that element')(g) : undefined,
          ),
      )
    }
    case 'edit-screen': {
      const screen = project().screens.find((s) => s.id === a.screenId)
      if (!screen) {
        say('I couldn’t find that screen. Select it on the canvas and ask again.')
        return
      }
      return runGeneration(
        `Updating **${screen.name}**.`,
        ['Editing the screen'],
        screen.id,
        async (msgId, signal) => {
          await editScreen(screen.id, a.request, opts(signal))
          update(msgId, { content: `Updated **${screen.name}**.` })
        },
      )
    }
    case 'design-system': {
      const section = a.section ?? undefined
      return runGeneration(
        `Exploring ${section ? `${sectionLabel(section)} ` : 'design system '}options.`,
        [`Designing ${variantCount()} options`],
        undefined,
        async (msgId, signal) => {
          const groupId = await generateDesignSystemVariants(
            a.request || 'Explore design system options for this product.',
            section,
            opts(signal),
          )
          useUI.getState().openDesignSystem(section)
          update(msgId, {
            content: 'Design system options are ready in the Design panel.',
            producedGroupId: groupId,
          })
        },
      )
    }
    case 'reply':
      say(a.text)
  }
}

const SECTION_LABELS: Record<TokenSection, string> = {
  colors: 'colour',
  typography: 'type',
  radius: 'radius',
  spacing: 'spacing',
  shadows: 'shadow',
  components: 'component',
}

function sectionLabel(s: TokenSection): string {
  return SECTION_LABELS[s] ?? s
}

/** Wrap a generation in a status message with steps and stop support. */
async function runGeneration(
  intro: string,
  labels: string[],
  screenId: ScreenId | undefined,
  work: (messageId: ChatMessageId, signal: AbortSignal) => Promise<unknown>,
  existingMessageId?: ChatMessageId,
): Promise<void> {
  const msgId = existingMessageId ?? say(intro, { status: 'streaming' })
  if (existingMessageId)
    update(msgId, { content: intro, status: 'streaming', questions: undefined })
  steps(msgId, labels)
  const turn = beginTurn(msgId)
  if (screenId) turn.screenIds.add(screenId)
  try {
    await work(msgId, turn.controller.signal)
    const stopped = turn.controller.signal.aborted
    const failed =
      !stopped &&
      useProject.getState().project?.chat.find((m) => m.id === msgId)?.status === 'error'
    useChat.getState().finishSteps(msgId, failed ? 'error' : 'done')
    if (stopped)
      update(msgId, {
        content: 'Stopped. Anything that finished is on the canvas.',
        status: 'done',
      })
    else if (!failed) update(msgId, { status: 'done' })
  } catch (e) {
    useChat.getState().finishSteps(msgId, 'error')
    update(msgId, {
      content: isAbort(e, turn.controller.signal)
        ? 'Stopped.'
        : `That didn’t work: ${e instanceof Error ? e.message : String(e)}`,
      status: isAbort(e, turn.controller.signal) ? 'done' : 'error',
    })
  } finally {
    endTurn(turn)
  }
}

/** After a variant group finishes, say how it went and link to it. */
function finishGroup(msgId: ChatMessageId, screenId: ScreenId, what: string) {
  return (groupId: VariantGroupId) => {
    const g = project()
      .screens.find((s) => s.id === screenId)
      ?.variantGroups.find((x) => x.id === groupId)
    const ready = project()
      .screens.find((s) => s.id === screenId)
      ?.variants.filter((v) => g?.variantIds.includes(v.id) && v.status === 'ready').length
    if (g?.status === 'cancelled')
      update(msgId, {
        content: 'Stopped. Anything that finished is on the canvas.',
        producedGroupId: groupId,
      })
    else if (g?.status === 'error' || !ready)
      update(msgId, {
        content: `The variants for ${what} didn’t come back. Check the AI settings and try again.`,
        status: 'error',
        producedGroupId: groupId,
      })
    else
      update(msgId, {
        content: `Here ${ready === 1 ? 'is **1 variant**' : `are **${ready} variants**`} of ${what.startsWith('that') ? what : `**${what}**`}. Pick one on the canvas.`,
        producedGroupId: groupId,
      })
  }
}

// ── pages and the per-page interview ───────────────────────────────────────

function pageContext(name: string, request: string): string {
  const p = project()
  const others = p.screens.map((s) => s.name).join(', ')
  return `A new "${name}" page for ${p.designSystem.brief.productName || 'this product'}${
    p.designSystem.brief.productDescription ? ` (${p.designSystem.brief.productDescription})` : ''
  }.
The user asked: ${request}
${others ? `Existing pages: ${others}.` : ''}
Brand, colours and type are already decided. Ask only what you need to design this page well: its goal, the sections it needs, real content (names, prices, headlines), and anything to copy or avoid. One or two questions per round.`
}

/** Start a new page: a short interview first (unless turned off), then variants. */
async function startPage(
  name: string,
  request: string,
  attachments: ChatAttachment[],
): Promise<void> {
  const depth = engineDepth('page', useSettings.getState().settings.interviewDepth)
  if (!depth) return generatePage(name, request, undefined, attachments)
  const session = createSession({
    kind: 'page',
    depth,
    context: pageContext(name, request),
    page: { name, request },
  })
  const msgId = say(`Before I design **${name}**, a couple of quick questions.`, {
    status: 'streaming',
  })
  await continuePageInterview({ session, messageId: msgId, name, request, attachments }, true)
}

async function continuePageInterview(
  pending: {
    session: InterviewSession
    messageId: ChatMessageId
    name: string
    request: string
    attachments: ChatAttachment[]
  },
  first = false,
): Promise<void> {
  const msgId = first ? pending.messageId : say('Thinking…', { status: 'streaming' })
  const turn = beginTurn(msgId)
  let session = pending.session
  try {
    session = await advance(runAI, session, turn.controller.signal)
  } catch {
    update(msgId, { content: 'Stopped. Ask again whenever you’re ready.', status: 'done' })
    endTurn(turn)
    return
  }
  endTurn(turn)
  if (session.status === 'asking') {
    update(msgId, {
      content: first
        ? `Before I design **${pending.name}**, a couple of quick questions.`
        : 'A bit more:',
      questions: session.questions,
      status: 'done',
    })
    useChat.getState().setInterview({ ...pending, session, messageId: msgId })
    return
  }
  const brief = toPageBrief(session.brief, session.transcript, {
    pageName: pending.name,
    request: pending.request,
  })
  await generatePage(pending.name, pending.request, brief, pending.attachments, msgId)
}

async function generatePage(
  name: string,
  request: string,
  brief: PageBrief | undefined,
  attachments: ChatAttachment[],
  messageId?: ChatMessageId,
): Promise<void> {
  const n = variantCount()
  const images = attachments.map(toImageInput).filter((x) => !!x)
  await runGeneration(
    `Designing **${name}** with ${n} variants.`,
    ['Adding the page', `Designing ${n} variants`],
    undefined,
    async (msgId, signal) => {
      const screenId = useProject.getState().addScreen({
        name,
        device: useSettings.getState().settings.defaultDevice,
        brief,
      })
      useChat.getState().turn?.screenIds.add(screenId)
      emit({ type: 'canvas/focus-screen', screenId })
      useChat.getState().advanceStep(msgId, 1)
      const groupId = await generateScreenVariants(screenId, request, {
        signal,
        images: images.length ? images : undefined,
      })
      finishGroup(msgId, screenId, name)(groupId)
    },
    messageId,
  )
}

/** Screenshot → editable screen with up to three versions. */
async function runScreenshot(
  attachments: ChatAttachment[],
  name?: string,
  request?: string,
): Promise<void> {
  const images = attachments.map(toImageInput).filter((x) => !!x)
  const n = Math.min(SCREENSHOT_LABELS.length, variantCount())
  await runGeneration(
    'Rebuilding the screenshot as an editable screen.',
    [`Building ${n === 1 ? 'a close copy' : `${n} versions`}`],
    undefined,
    async (msgId, signal) => {
      const r = await importScreenshot({
        images,
        name,
        request,
        signal,
        onScreen: (id) => useChat.getState().turn?.screenIds.add(id),
      })
      if (signal.aborted) return
      const kinds = SCREENSHOT_LABELS.slice(0, n).map((l) => l.toLowerCase())
      update(msgId, {
        producedGroupId: r.groupId,
        ...(r.ready
          ? {
              content:
                n === 1
                  ? 'Here’s an editable **close copy** of the screenshot. Select anything to change it.'
                  : `Here are ${r.ready} versions: ${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]}. Pick one on the canvas.`,
            }
          : {
              content:
                'I couldn’t rebuild that screenshot. Try a sharper image, or check the AI settings.',
              status: 'error' as const,
            }),
      })
    },
  )
}

/** Turn images into a screen from the screenshot button (with a user message). */
export async function screenshotToScreen(attachments: ChatAttachment[], text = ''): Promise<void> {
  if (!attachments.length || isBusy() || !useProject.getState().project) return
  if (useChat.getState().interview) useChat.getState().setInterview(null)
  useProject.getState().addMessage({
    role: 'user',
    content: text.trim() || 'Turn this screenshot into a screen.',
    context: { kind: 'project' },
    attachments,
  })
  const cmd = text.trim().startsWith('/') ? parseSlashCommand(text.trim()) : null
  if (cmd?.kind === 'screenshot') return runScreenshot(attachments, cmd.name, cmd.request)
  return runScreenshot(attachments, undefined, text.trim() || undefined)
}

/** Show the variants a message produced, reopening the set if it was closed. */
export function focusProducedGroup(groupId: VariantGroupId): void {
  const p = useProject.getState().project
  const screen = p?.screens.find((s) => s.variantGroups.some((g) => g.id === groupId))
  if (screen) showGroup(screen.id, groupId)
  else if (p?.designSystem.variantGroups.some((g) => g.id === groupId))
    useUI.getState().openDesignSystem()
}
