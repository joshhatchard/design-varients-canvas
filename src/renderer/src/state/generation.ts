import * as engine from '@shared/ai/engine'
import { normalizeScreenHtml, replaceElement, describeElement } from '@shared/html/element-ids'
import { mergeSection } from '@shared/design-system/css'
import type { ElementId, ScreenId, TokenSection, VariantGroupId } from '@shared/types'
import { runAI } from './ai-runner'
import { currentVariant, useProject } from './project-store'
import { useSettings } from './settings-store'
import { useUI } from './ui-store'
import { emit } from '../lib/event-bus'

/**
 * Orchestration: turns user intents into engine calls and store updates.
 * This is the seam between UI features and the AI engine; UI calls these,
 * never the engine directly.
 */

const controllers = new Map<VariantGroupId, AbortController>()
const variantCount = () => Math.min(8, Math.max(1, useSettings.getState().settings.variantCount))
const project = () => {
  const p = useProject.getState().project
  if (!p) throw new Error('No project open')
  return p
}

export function cancelGroup(groupId: VariantGroupId): void {
  controllers.get(groupId)?.abort()
}

/** Generate N whole-screen variants (new screen or a fresh take on an existing one). */
export async function generateScreenVariants(
  screenId: ScreenId,
  request: string,
): Promise<VariantGroupId> {
  const store = useProject.getState()
  const count = variantCount()
  const { groupId, variantIds } = store.startVariantGroup({
    screenId,
    scope: { kind: 'screen' },
    prompt: request,
    count,
    source: () => ({ kind: 'generate', prompt: request }),
  })
  const ac = new AbortController()
  controllers.set(groupId, ac)
  emit({ type: 'canvas/focus-group', screenId, groupId })
  const screen = project().screens.find((s) => s.id === screenId)!
  try {
    const results = await engine.generateScreenVariants({
      runner: runAI,
      project: project(),
      screen,
      request,
      count,
      signal: ac.signal,
      onProgress: ({ index, partial }) => {
        if (partial?.html)
          useProject.getState().updateVariant(screenId, variantIds[index]!, {
            status: 'streaming',
            html: partial.html,
            label: partial.name ?? `Variant ${index + 1}`,
          })
      },
    })
    results.forEach((r, i) => {
      const id = variantIds[i]!
      if (r instanceof Error)
        useProject.getState().updateVariant(screenId, id, { status: 'error', error: r.message })
      else
        useProject.getState().updateVariant(screenId, id, {
          status: 'ready',
          html: normalizeScreenHtml(r.html),
          label: r.name ?? `Variant ${i + 1}`,
          rationale: r.rationale,
        })
    })
    useProject
      .getState()
      .setGroupStatus(
        screenId,
        groupId,
        results.every((r) => r instanceof Error) ? 'error' : 'open',
      )
  } catch (e) {
    useProject
      .getState()
      .setGroupStatus(screenId, groupId, ac.signal.aborted ? 'cancelled' : 'error')
    if (!ac.signal.aborted) emit({ type: 'toast', level: 'error', message: String(e) })
  } finally {
    controllers.delete(groupId)
  }
  return groupId
}

/** Add a new screen by prompt, then generate its variants. */
export async function addScreenByPrompt(name: string, request: string): Promise<ScreenId> {
  const id = useProject
    .getState()
    .addScreen({ name, device: useSettings.getState().settings.defaultDevice })
  emit({ type: 'canvas/focus-screen', screenId: id })
  void generateScreenVariants(id, request)
  return id
}

/** N variants of one element; each becomes a full-screen variant with the subtree swapped. */
export async function generateElementVariants(
  screenId: ScreenId,
  elementId: ElementId,
  request: string,
): Promise<VariantGroupId | null> {
  const screen = project().screens.find((s) => s.id === screenId)
  const base = currentVariant(screen)
  if (!screen || !base) return null
  const count = variantCount()
  const { groupId, variantIds } = useProject.getState().startVariantGroup({
    screenId,
    scope: { kind: 'element', elementId },
    prompt: request,
    count,
    source: () => ({ kind: 'element', prompt: request, parentVariantId: base.id, elementId }),
  })
  const ac = new AbortController()
  controllers.set(groupId, ac)
  emit({ type: 'canvas/focus-group', screenId, groupId })
  try {
    const results = await engine.generateElementVariants({
      runner: runAI,
      project: project(),
      screenHtml: base.html,
      elementId,
      request,
      count,
      signal: ac.signal,
    })
    results.forEach((r, i) => {
      const id = variantIds[i]!
      if (r instanceof Error)
        return useProject
          .getState()
          .updateVariant(screenId, id, { status: 'error', error: r.message })
      try {
        useProject.getState().updateVariant(screenId, id, {
          status: 'ready',
          html: replaceElement(base.html, elementId, r.html),
          label: r.name ?? `Option ${i + 1}`,
          rationale: r.rationale,
        })
      } catch (err) {
        useProject.getState().updateVariant(screenId, id, { status: 'error', error: String(err) })
      }
    })
    useProject.getState().setGroupStatus(screenId, groupId, 'open')
  } catch {
    useProject
      .getState()
      .setGroupStatus(screenId, groupId, ac.signal.aborted ? 'cancelled' : 'error')
  } finally {
    controllers.delete(groupId)
  }
  return groupId
}

/** Direct edit of the current variant (no choice): becomes a new current variant. */
export async function editScreen(screenId: ScreenId, request: string): Promise<void> {
  const screen = project().screens.find((s) => s.id === screenId)
  const base = currentVariant(screen)
  if (!base) return void generateScreenVariants(screenId, request)
  const r = await engine.editScreen({ runner: runAI, project: project(), html: base.html, request })
  useProject.getState().commitVariant(screenId, {
    label: r.name ?? 'Edited',
    html: normalizeScreenHtml(r.html),
    rationale: r.rationale,
    source: { kind: 'edit', prompt: request, parentVariantId: base.id },
  })
}

/** Variants of the whole design system or one section. */
export async function generateDesignSystemVariants(
  request: string,
  section?: TokenSection,
): Promise<VariantGroupId> {
  const store = useProject.getState()
  const groupId = store.addDesignSystemGroup({
    scope: section ? { kind: 'section', section } : { kind: 'all' },
    prompt: request,
    candidates: [],
    status: 'generating',
  })
  const results = await engine.generateDesignSystemCandidates({
    runner: runAI,
    project: project(),
    request,
    section,
    count: variantCount(),
  })
  const base = project().designSystem.tokens
  const candidates = results
    .filter((r): r is Exclude<typeof r, Error> => !(r instanceof Error))
    .map((r, i) => ({
      id: `cand_${i}`,
      label: r.label,
      rationale: r.rationale,
      tokens: section ? mergeSection(base, r.tokens, section) : r.tokens,
    }))
  useProject.getState().updateDesignSystemGroup(groupId, {
    candidates,
    status: candidates.length ? 'open' : 'error',
    error: candidates.length ? undefined : 'No candidates came back',
  })
  return groupId
}

export function pickDesignSystemCandidate(groupId: VariantGroupId, candidateId: string): void {
  const g = project().designSystem.variantGroups.find((x) => x.id === groupId)
  const c = g?.candidates.find((x) => x.id === candidateId)
  if (!c) return
  useProject.getState().setTokens(structuredClone(c.tokens))
  useProject
    .getState()
    .updateDesignSystemGroup(groupId, { status: 'resolved', chosenCandidateId: candidateId })
}

/** Chat entry point: record the message, classify, dispatch. */
export async function sendChat(text: string): Promise<void> {
  const store = useProject.getState()
  const sel = useUI.getState().selectedElement
  const screenIds = useUI.getState().selectedScreenIds
  const p = project()
  const selScreen = p.screens.find((s) => s.id === (sel?.screenId ?? screenIds[0]))
  const selDesc = sel
    ? `element ${sel.elementId} (${describeElement(currentVariant(selScreen)?.html ?? '', sel.elementId) ?? ''}) on screen "${selScreen?.name}"`
    : selScreen
      ? `screen "${selScreen.name}" (${selScreen.id})`
      : ''
  store.addMessage({
    role: 'user',
    content: text,
    context: sel
      ? { kind: 'element', screenId: sel.screenId, elementId: sel.elementId }
      : selScreen
        ? { kind: 'screen', screenId: selScreen.id }
        : { kind: 'project' },
  })
  const replyId = store.addMessage({
    role: 'assistant',
    content: '…',
    context: { kind: 'project' },
    status: 'streaming',
  })
  try {
    const intent = await engine.classifyIntent(runAI, {
      project: p,
      message: text,
      selection: selDesc,
    })
    const say = (content: string, producedGroupId?: VariantGroupId) =>
      useProject.getState().updateMessage(replyId, { content, status: 'done', producedGroupId })
    switch (intent.kind) {
      case 'add-screen': {
        say(`Adding "${intent.name}" with ${variantCount()} variants to choose from.`)
        await addScreenByPrompt(intent.name, intent.request)
        break
      }
      case 'screen-variants': {
        say(`Making ${variantCount()} variants.`)
        const g = await generateScreenVariants(intent.screenId, intent.request)
        say(`Here are ${variantCount()} variants. Pick one on the canvas.`, g)
        break
      }
      case 'edit-screen':
        say('Updating the screen.')
        await editScreen(intent.screenId, intent.request)
        say('Done.')
        break
      case 'element-variants': {
        if (!sel) {
          say('Select an element on the canvas first, then ask again.')
          break
        }
        say(`Making ${variantCount()} options for that element.`)
        const g = await generateElementVariants(sel.screenId, sel.elementId, intent.request)
        say('Options are on the canvas.', g ?? undefined)
        break
      }
      case 'design-system': {
        say('Exploring design system options.')
        await generateDesignSystemVariants(intent.request, intent.section ?? undefined)
        useUI.getState().openDesignSystem(intent.section ?? undefined)
        say('Design system options are ready in the Design panel.')
        break
      }
      case 'reply':
        say(intent.text)
        break
    }
  } catch (e) {
    useProject
      .getState()
      .updateMessage(replyId, { content: `Something went wrong: ${String(e)}`, status: 'error' })
  }
}
