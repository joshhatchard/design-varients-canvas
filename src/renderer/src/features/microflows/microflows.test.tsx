import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AIRunInput } from '@shared/ai/runner'
import { useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { Canvas } from '../canvas/Canvas'
import { useCanvas } from '../canvas/canvas-store'
import { createMicroflow } from '../canvas/edit-actions'
import { ToolPill } from '../../app/ToolPill'
import { VariantsLayer } from '../variants/VariantsLayer'
import { MicroflowPicker } from './MicroflowPicker'

vi.mock('../../state/ai-runner', async () => {
  const { createMockProvider } = await import('@shared/ai/providers/mock')
  const mock = createMockProvider({ delayMs: 0 })
  let n = 0
  return {
    runAI: async (input: AIRunInput, opts?: { signal?: AbortSignal }) =>
      (
        await mock.run(
          { runId: `ui${n++}`, provider: 'mock', ...input },
          () => {},
          opts?.signal ?? new AbortController().signal,
        )
      ).text,
  }
})

afterEach(cleanup)

Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 })
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 800 })

beforeEach(() => {
  useProject.getState().close()
  useUI.setState({ selectedScreenIds: [], selectedElement: null, tool: 'move' })
  useCanvas.setState({ flowEditIds: [], flowPickerOpen: false, editingText: null })
  useProject.getState().newProject('Flows')
  useProject.getState().setViewport({ x: 0, y: 0, zoom: 1 })
})

const screens = () => useProject.getState().project!.screens

describe('creating a microflow', () => {
  it('the frame tool offers a Microflow preset that opens the template picker', () => {
    render(<ToolPill />)
    act(() => useUI.getState().setTool('frame'))
    fireEvent.click(screen.getByTestId('frame-preset-microflow'))
    expect(useCanvas.getState().flowPickerOpen).toBe(true)
  })

  it('the picker starts a 480 x 360 microflow from a template, selected and playing', () => {
    useCanvas.setState({ flowPickerOpen: true })
    render(<MicroflowPicker />)
    expect(screen.getByText('Variant: variants picker')).toBeTruthy()
    fireEvent.click(screen.getByTestId('microflow-template-variants-picker'))
    const s = screens()[0]!
    expect(s).toMatchObject({
      name: 'Variant: variants picker',
      kind: 'microflow',
      device: 'custom',
      frame: { width: 480, height: 360 },
    })
    expect(s.variants[0]!.html).toContain('data-dv-action="select:options"')
    expect(useUI.getState().selectedScreenIds).toEqual([s.id])
    expect(useCanvas.getState().flowPickerOpen).toBe(false)
  })

  it('a blank microflow asks you to describe it in the chat', () => {
    useCanvas.setState({ flowPickerOpen: true })
    render(<MicroflowPicker />)
    fireEvent.click(screen.getByTestId('microflow-blank'))
    expect(screens()[0]).toMatchObject({ name: 'Microflow 1', kind: 'microflow' })
    expect(useUI.getState().rightPanel).toBe('chat')
  })
})

describe('a microflow on the canvas', () => {
  it('shows a Flow badge and a Play / Edit toggle, and plays by default', () => {
    const id = createMicroflow('variants-picker')!
    render(<Canvas />)
    expect(screen.getByTestId('flow-badge').textContent).toBe('Flow')
    const play = screen.getByRole('radio', { name: 'Play' })
    expect(play.getAttribute('aria-checked')).toBe('true')
    // The frame starts interactive (prototype mode) so clicks run the interaction.
    const iframe = document.querySelector('iframe[title$=":canvas"]')!
    expect(iframe.getAttribute('srcdoc')).toContain('"interactive":true')
    fireEvent.click(screen.getByRole('radio', { name: 'Edit' }))
    expect(useCanvas.getState().flowEditIds).toEqual([id])
    // A page keeps its device toggle and no badge.
    act(() => void useProject.getState().addScreen({ name: 'Page', html: '<main>Hi</main>' }))
    expect(screen.getAllByTestId('flow-badge')).toHaveLength(1)
    expect(screen.getByRole('radiogroup', { name: 'Frame size' })).toBeTruthy()
  })

  it('offers Try 3 ways when selected, and lays out three live ways', async () => {
    const id = createMicroflow('variants-picker')!
    render(
      <>
        <Canvas />
        <VariantsLayer />
      </>,
    )
    fireEvent.click(screen.getByTestId('try-3-ways'))
    await waitFor(() => expect(screen.getAllByTestId('way-rationale')).toHaveLength(3), {
      timeout: 4000,
    })
    const g = screens().find((s) => s.id === id)!.variantGroups[0]!
    expect(g.status).toBe('open')
    expect(screen.getByText(/3 ways · click through each/)).toBeTruthy()
    const alts = Array.from(document.querySelectorAll('iframe[title$=":alt"]'))
    expect(alts).toHaveLength(3)
    for (const f of alts) expect(f.getAttribute('srcdoc')).toContain('"interactive":true')
  })

  it('has no Try 3 ways for a page', () => {
    const id = useProject.getState().addScreen({ name: 'Page', html: '<main>Hi</main>' })
    useUI.getState().selectScreens([id])
    render(<Canvas />)
    expect(screen.getByTestId('selection-toolbar')).toBeTruthy()
    expect(screen.queryByTestId('try-3-ways')).toBeNull()
  })
})
