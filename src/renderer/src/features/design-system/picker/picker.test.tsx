import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DvBridge } from '@shared/bridge'
import { DEFAULT_SETTINGS, type AppSettings, type DesignTokens, type Project } from '@shared/types'

// Iframes aren't needed here: a box that shows the tokens it was given stands in for a frame.
vi.mock('../../screens/ScreenFrame', () => ({
  ScreenFrame: (p: { frameId: string; tokens: DesignTokens }) => (
    <div
      data-testid="frame"
      data-primary={p.tokens.colors.primary}
      data-background={p.tokens.colors.background}
      data-radius={p.tokens.radius.md}
      data-unit={String(p.tokens.spacing.unit)}
      data-heading={p.tokens.typography.fonts.display.family}
    />
  ),
}))
// The offline mock provider stands in for the AI engine (no real AI calls).
vi.mock('../../../state/ai-runner', async () => {
  const { createMockProvider } = await import('@shared/ai/providers/mock')
  const mock = createMockProvider({ delayMs: 0 })
  let n = 0
  return {
    runAI: vi.fn(
      async (input: object, opts?: { signal?: AbortSignal }) =>
        (
          await mock.run(
            { runId: `t${n++}`, provider: 'mock', ...input } as never,
            () => {},
            opts?.signal ?? new AbortController().signal,
          )
        ).text,
    ),
  }
})

const { setBridge } = await import('../../../platform')
const { createEmptyProject, useProject } = await import('../../../state/project-store')
const { useSettings } = await import('../../../state/settings-store')
const { saveToLibrary } = await import('../library')
const { usePicker } = await import('./picker-store')
const { DesignSystemsSection } = await import('./DesignSystemsSection')
const { saveExistingSystem } = await import('./save')
const { groupDesignSystems } = await import('../../home/design-systems')
const { DEFAULT_TOKENS } = await import('@shared/design-system/defaults')

function fakeBridge(initial: Project[] = []) {
  let settings = structuredClone(DEFAULT_SETTINGS)
  const store = new Map(initial.map((p) => [p.id, structuredClone(p)]))
  const bridge = {
    platform: 'web',
    os: 'web',
    projects: {
      list: async () => [],
      load: async (id: string) => structuredClone(store.get(id as Project['id']) ?? null),
      save: async (p: Project) => void store.set(p.id, structuredClone(p)),
      delete: async () => {},
      listTrash: async () => [],
      restore: async () => null,
      deleteForever: async () => {},
    },
    settings: {
      load: async () => structuredClone(settings),
      save: async (next: AppSettings) => void (settings = structuredClone(next)),
    },
    ai: {
      detect: async () => [],
      detectOne: async () => ({ id: 'mock', label: 'mock', available: true }),
      run: async () => ({ runId: '', text: '' }),
      cancel: async () => {},
      onEvent: () => () => {},
    },
    files: { saveAs: async () => null, pickImages: async () => [], openText: async () => null },
    shell: { openExternal: async () => {} },
  } as unknown as DvBridge
  return { bridge, store }
}

const frames = () => screen.getAllByTestId('frame')
let store: Map<string, Project>

beforeEach(() => {
  useSettings.setState({ settings: structuredClone(DEFAULT_SETTINGS) })
  const f = fakeBridge()
  store = f.store
  setBridge(f.bridge)
  usePicker.getState().close()
  useProject.setState({ project: null })
})
afterEach(() => {
  cleanup()
  setBridge(null)
})

describe('fine-tuning a shared system', () => {
  it('keeps the dark value of a colour only one project has', async () => {
    const borrower = createEmptyProject('A')
    borrower.designSystem.tokens.colors.mine = '#00ff00'
    borrower.designSystem.tokens.darkColors = { mine: '#003300' }
    store.set(borrower.id, borrower)
    const tokens = structuredClone(DEFAULT_TOKENS)
    tokens.darkColors = { background: '#000000' }
    await saveExistingSystem({ projectIds: [borrower.id], name: 'B', tokens })
    expect(store.get(borrower.id)!.designSystem.tokens.darkColors).toEqual({
      background: '#000000',
      mine: '#003300',
    })
  })
})

describe('design-system picker', () => {
  it('saves a tuned option independently and starts a project with it', async () => {
    const onChanged = vi.fn()
    const onOpenProject = vi.fn()
    render(
      <DesignSystemsSection systems={[]} onChanged={onChanged} onOpenProject={onOpenProject} />,
    )
    expect(screen.getByText('No design systems yet')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('new-design-system'))
    fireEvent.change(screen.getByLabelText('Describe the feel'), {
      target: { value: 'calm fintech' },
    })
    fireEvent.click(screen.getByTestId('generate-systems'))
    expect(screen.getAllByText(/Designing option/)).toHaveLength(3)

    const options = await screen.findAllByTestId('system-option', {}, { timeout: 3000 })
    expect(options).toHaveLength(3)
    // Each option previews its own tokens; the mock makes them clearly different.
    const backgrounds = new Set(frames().map((f) => f.dataset.background))
    expect(backgrounds.size).toBeGreaterThan(1)

    const name = within(options[1]!).getByRole('heading').textContent!
    fireEvent.click(within(options[1]!).getByRole('button', { name: `Use ${name}` }))

    // Fine-tune: big previews follow the controls instantly.
    expect(screen.getByLabelText('Design system name')).toHaveValue(name)
    fireEvent.click(screen.getByRole('radio', { name: 'Pill' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Roomy' }))
    fireEvent.click(screen.getByRole('radio', { name: '#059669' }))
    for (const f of frames()) {
      expect(f.dataset.radius).toBe('16px')
      expect(f.dataset.unit).toBe('5')
      expect(f.dataset.primary).toBe('#059669')
    }
    fireEvent.change(screen.getByLabelText('Heading font'), { target: { value: 'Fraunces' } })
    expect(frames()[0]!.dataset.heading).toBe('Fraunces')
    expect(screen.getByRole('radio', { name: 'Pill' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.change(screen.getByLabelText('Design system name'), {
      target: { value: 'Ledger calm' },
    })
    fireEvent.click(screen.getByTestId('save-design-system'))
    const card = await screen.findByTestId('design-system-card')
    expect(card).toHaveTextContent('Ledger calm')
    expect(store.size).toBe(0)
    expect(onChanged).toHaveBeenCalled()

    await act(async () => {
      useSettings.setState({ settings: structuredClone(DEFAULT_SETTINGS) })
      await useSettings.getState().load()
    })
    expect(await screen.findByTestId('design-system-card')).toHaveTextContent('Ledger calm')
    const [saved] = useSettings.getState().settings.designSystemLibrary!
    expect(saved!.tokens.radius.md).toBe('16px')
    expect(saved!.tokens.spacing).toEqual({ unit: 5, density: 'spacious' })
    expect(saved!.tokens.colors.primary).toBe('#059669')

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Ledger calm' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'New project with this system' }))
    await waitFor(() => expect(onOpenProject).toHaveBeenCalled())
    const [project] = store.values()
    expect(project!.onboarded).toBe(true)
    expect(project!.designSystem.tokens).toEqual(saved!.tokens)
    expect(project!.designSystem.id).not.toBe(saved!.id)
  })

  it('starts projects from a library draft without writing another library entry', async () => {
    const saved = await saveToLibrary(createEmptyProject('Ledger').designSystem)
    const onOpenProject = vi.fn()
    render(<DesignSystemsSection systems={[]} onChanged={vi.fn()} onOpenProject={onOpenProject} />)
    for (const name of ['First project', 'Second project']) {
      fireEvent.click(screen.getByRole('button', { name: 'Open Ledger' }))
      fireEvent.change(screen.getByLabelText('Design system name'), { target: { value: name } })
      fireEvent.click(screen.getByRole('button', { name: 'Start a project' }))
      await screen.findByRole('button', { name: 'Open Ledger' })
    }
    expect(onOpenProject).toHaveBeenCalledTimes(2)
    expect([...store.values()].map((project) => project.name)).toEqual([
      'First project',
      'Second project',
    ])
    expect(useSettings.getState().settings.designSystemLibrary).toEqual([saved])
  })

  it('copies project guidelines when saving a new library entry from Home', async () => {
    const project = createEmptyProject('Ledger')
    const guidelines = [{ id: 'rule', text: 'Use one primary action per screen.' }]
    project.designSystem.guidelines = guidelines
    render(
      <DesignSystemsSection
        systems={groupDesignSystems([project])}
        onChanged={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open Ledger' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save as new system' }))
    await waitFor(() => expect(usePicker.getState().view).toBe('list'))
    expect(useSettings.getState().settings.designSystemLibrary?.[0]?.guidelines).toEqual(guidelines)
  })

  it('saves a new draft to the library and starts a project in one action', async () => {
    act(() => usePicker.getState().choosePreset('neutral'))
    const onOpenProject = vi.fn()
    render(<DesignSystemsSection systems={[]} onChanged={vi.fn()} onOpenProject={onOpenProject} />)
    fireEvent.change(screen.getByLabelText('Design system name'), { target: { value: 'Ledger' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and start a project' }))
    await waitFor(() => expect(onOpenProject).toHaveBeenCalledOnce())
    const [project] = store.values()
    expect(project?.name).toBe('Ledger')
    expect(useSettings.getState().settings.designSystemLibrary).toEqual([
      expect.objectContaining({ name: 'Ledger', tokens: project?.designSystem.tokens }),
    ])
  })

  it('keeps a new draft open when project creation fails, without saving a library entry', async () => {
    const { bridge } = fakeBridge()
    const saveProject = vi.spyOn(bridge.projects, 'save').mockRejectedValue(new Error('disk full'))
    const saveSettings = vi.spyOn(bridge.settings, 'save')
    setBridge(bridge)
    act(() => usePicker.getState().choosePreset('neutral'))
    const onOpenProject = vi.fn()
    render(<DesignSystemsSection systems={[]} onChanged={vi.fn()} onOpenProject={onOpenProject} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save and start a project' }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save and start a project' })).toBeEnabled(),
    )
    expect(saveProject).toHaveBeenCalledOnce()
    expect(saveSettings).not.toHaveBeenCalled()
    expect(onOpenProject).not.toHaveBeenCalled()
    expect(usePicker.getState().view).toBe('tune')
  })

  it('rolls back both library entries when overlapping saves fail', async () => {
    const { bridge } = fakeBridge()
    setBridge(bridge)
    const saved = await saveToLibrary(createEmptyProject('Saved').designSystem)
    const saveSettings = vi
      .spyOn(bridge.settings, 'save')
      .mockRejectedValueOnce(new Error('first failure'))
      .mockRejectedValueOnce(new Error('second failure'))
    const results = await Promise.allSettled([
      saveToLibrary(createEmptyProject('First').designSystem),
      saveToLibrary(createEmptyProject('Second').designSystem),
    ])
    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected'])
    expect(saveSettings).toHaveBeenCalledTimes(2)
    expect(useSettings.getState().settings.designSystemLibrary).toEqual([saved])
    const recovered = await saveToLibrary(createEmptyProject('Recovered').designSystem)
    expect((await bridge.settings.load()).designSystemLibrary).toEqual([recovered, saved])
  })

  it('light/dark toggle changes only the preview, and Reset undoes the tweaks', async () => {
    act(() => usePicker.getState().choosePreset('neutral'))
    render(<DesignSystemsSection systems={[]} onChanged={vi.fn()} onOpenProject={vi.fn()} />)
    const lightBg = frames()[0]!.dataset.background
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(frames()[0]!.dataset.background).not.toBe(lightBg)
    expect(usePicker.getState().draft!.tokens.colors.background).toBe(lightBg)

    fireEvent.click(screen.getByRole('radio', { name: 'Sharp' }))
    expect(usePicker.getState().draft!.tokens.radius.md).toBe('2px')
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }))
    expect(usePicker.getState().draft!.tokens.radius.md).toBe(DEFAULT_TOKENS.radius.md)
  })

  it('Advanced is hidden by default and its editors edit the draft, not an open project', async () => {
    const open = createEmptyProject('Open one')
    useProject.getState().load(open)
    act(() => usePicker.getState().choosePreset('neutral'))
    render(<DesignSystemsSection systems={[]} onChanged={vi.fn()} onOpenProject={vi.fn()} />)
    expect(screen.queryByTestId('advanced-tokens')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Advanced/ }))
    expect(screen.getByTestId('advanced-tokens')).toBeInTheDocument()

    const { patchTokens } = await import('../actions')
    act(() => patchTokens((t) => void (t.colors.accent = '#123456')))
    expect(usePicker.getState().draft!.tokens.colors.accent).toBe('#123456')
    expect(useProject.getState().project!.designSystem.tokens.colors.accent).toBe(
      DEFAULT_TOKENS.colors.accent,
    )

    // Closing the disclosure hands the editors back to the open project.
    fireEvent.click(screen.getByRole('button', { name: /Advanced/ }))
    act(() => patchTokens((t) => void (t.colors.accent = '#654321')))
    expect(useProject.getState().project!.designSystem.tokens.colors.accent).toBe('#654321')
  })

  it('existing system: opens in fine-tune and saving updates every project using it', async () => {
    const a = createEmptyProject('Banking app')
    const b = createEmptyProject('Wallet')
    const f = fakeBridge([a, b])
    store = f.store
    setBridge(f.bridge)
    const onChanged = vi.fn()
    render(
      <DesignSystemsSection
        systems={groupDesignSystems([a, b])}
        onChanged={onChanged}
        onOpenProject={vi.fn()}
      />,
    )
    const card = screen.getByTestId('design-system-card')
    expect(card).toHaveTextContent('2 projects')
    expect(within(card).getByTestId('frame')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: /^Open / }))

    expect(screen.getByRole('button', { name: 'Back to design systems' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Compact' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    for (const p of store.values()) {
      expect(p.designSystem.tokens.spacing.unit).toBe(3)
      expect(p.designSystem.history?.at(-1)?.label).toBe('Fine-tuned')
      // The name wasn't touched, so it isn't rewritten.
      expect(p.designSystem.name).toMatch(/ system$/)
    }
  })

  it('shows an error with a retry when no options come back', async () => {
    const { runAI } = await import('../../../state/ai-runner')
    const impl = vi.mocked(runAI).getMockImplementation()!
    vi.mocked(runAI).mockRejectedValue(new Error('No engine connected'))
    render(<DesignSystemsSection systems={[]} onChanged={vi.fn()} onOpenProject={vi.fn()} />)
    fireEvent.click(screen.getByTestId('new-design-system'))
    fireEvent.click(screen.getByTestId('generate-systems'))
    expect(await screen.findByRole('alert')).toHaveTextContent('No engine connected')
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
    // Presets still work without an engine.
    fireEvent.click(screen.getByRole('button', { name: /Editorial/ }))
    expect(screen.getByLabelText('Design system name')).toHaveValue('Editorial')
    vi.mocked(runAI).mockImplementation(impl)
  })
})
