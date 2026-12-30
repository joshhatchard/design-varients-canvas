import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMockProvider } from '@shared/ai/providers/mock'
import { DEFAULT_TOKENS } from '@shared/design-system/defaults'
import { diffTokens } from '@shared/design-system/diff'
import { migrateProject } from '@shared/persistence/schema'
import type { DvBridge } from '@shared/bridge'
import { DEFAULT_SETTINGS, type ProjectSummary } from '@shared/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useProjectsList } from '../../app/projects-list'
import { setBridge } from '../../platform'
import { useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { useHomeDetails } from '../home/home-store'
import {
  applyCandidate,
  applyDesignFile,
  applyPreset,
  applyProposal,
  changeByPrompt,
  designMdText,
  exploreVariants,
  importFromUrl,
  normalizeForPreview,
  parseDesignFile,
  presetProposal,
  proposeChange,
  restoreVersion,
  savedSystemProposal,
  saveVersion,
} from './actions'
import { ProposedChange } from './ProposedChange'
import { DesignSystemPanel } from './DesignSystemPanel'
import { useDsEditor } from './editor-store'
import { ColorEditor } from './editors/ColorEditor'
import { PresetsPanel } from './editors/LibraryPanels'
import { ComponentEditor } from './editors/ShapeEditors'
import { SaveToLibraryButton } from './SaveToLibraryButton'

// Offline AI: the mock provider answers the design-system prompt contracts.
vi.mock('../../state/ai-runner', () => ({
  runAI: vi.fn(async (input: { system: string; prompt: string }) => {
    const r = await createMockProvider({ delayMs: 0 }).run(
      { runId: 't', provider: 'mock', ...input },
      () => {},
      new AbortController().signal,
    )
    return r.text
  }),
}))

// Screen iframes are covered by the screens workstream; keep these tests DOM-only.
vi.mock('../screens/ScreenFrame', () => ({
  ScreenFrame: () => <div data-testid="screen-frame" />,
}))

const tokens = () => useProject.getState().project!.designSystem.tokens

beforeEach(() => {
  useProject.getState().close()
  useProject.getState().newProject('Demo')
  useUI.getState().closeDesignSystem()
  useDsEditor.setState({
    tab: 'overview',
    sectionTab: 'tokens',
    proposal: null,
    previewScreenId: null,
  })
})

afterEach(() => {
  cleanup()
  useSettings.setState({ settings: structuredClone(DEFAULT_SETTINGS) })
  setBridge(null)
})

describe('design-system actions', () => {
  it('applies a preset to every screen via the tokens', () => {
    applyPreset('brutalist')
    expect(tokens().radius.md).toBe('0px')
    expect(tokens().components?.buttonPrimary).toContain('uppercase')
  })

  describe('switching to a saved system', () => {
    const system = () => useProject.getState().project!.designSystem
    const switchTo = (only?: string) => {
      const other = structuredClone(system())
      other.tokens.radius.md = '0px'
      other.tokens.colors.primary = '#ff0000'
      // A custom colour only the current system has.
      useProject
        .getState()
        .setTokens({ ...tokens(), colors: { ...tokens().colors, mine: '#00ff00' } })
      const before = structuredClone(system())
      const p = savedSystemProposal({ ...other, name: 'Other system' })
      const paths = diffTokens(p.before, p.after).map((c) => c.path)
      applyProposal(p, only ? [only] : paths)
      return { other, before }
    }

    it('takes exactly its tokens and keeps the name and guidelines', () => {
      const { other, before } = switchTo()
      expect(JSON.stringify(tokens())).toBe(JSON.stringify(other.tokens))
      expect(system().name).toBe(before.name)
      expect(system().guidelines).toEqual(before.guidelines)
    })

    it('keeps a custom colour that a screen still uses, also after a restore', () => {
      const screenId = useProject.getState().addScreen({
        name: 'Home',
        html: '<div class="hover:bg-mine/50">Hi</div>',
      })
      switchTo()
      expect(tokens().colors.mine).toBe('#00ff00')
      expect(tokens().colors.primary).toBe('#ff0000')
      restoreVersion(system().history![0]!.id)
      expect(tokens().colors.mine).toBe('#00ff00')
      expect(useProject.getState().project!.screens[0]!.id).toBe(screenId)
    })

    it('previews exactly what gets applied when a colour is removed', () => {
      const other = structuredClone(system())
      useProject.getState().setTokens({
        ...tokens(),
        colors: { ...tokens().colors, mine: '#00ff00' },
      })
      const p = savedSystemProposal(other)
      const paths = diffTokens(p.before, p.after).map((c) => c.path)
      const preview = normalizeForPreview(p.before, p.after, paths)
      expect(preview.colors.mine).toBeUndefined()
      applyProposal(p, paths)
      expect(tokens()).toEqual(preview)
    })

    it('keeps a colour used by a component recipe left unticked', () => {
      const other = structuredClone(system())
      other.tokens.components = { ...other.tokens.components!, buttonPrimary: 'bg-primary' }
      useProject.getState().setTokens({
        ...tokens(),
        colors: { ...tokens().colors, mine: '#00ff00' },
        components: { ...tokens().components!, buttonPrimary: 'bg-mine' },
      })
      const p = savedSystemProposal(other)
      const paths = diffTokens(p.before, p.after)
        .map((c) => c.path)
        .filter((path) => path !== 'components.buttonPrimary')
      expect(paths).toContain('colors.mine')
      applyProposal(p, paths)
      expect(tokens().components?.buttonPrimary).toBe('bg-mine')
      expect(tokens().colors.mine).toBe('#00ff00')
    })

    it('keeps the dark value of a used colour when the target has no dark palette', () => {
      useProject.getState().addScreen({ name: 'Home', html: '<div class="bg-mine"></div>' })
      const other = structuredClone(system())
      delete other.tokens.darkColors
      useProject.getState().setTokens({
        ...tokens(),
        colors: { ...tokens().colors, mine: '#00ff00' },
        darkColors: { ...tokens().darkColors, mine: '#003300' },
      })
      const p = savedSystemProposal(other)
      applyProposal(
        p,
        diffTokens(p.before, p.after).map((c) => c.path),
      )
      expect(tokens().darkColors).toEqual({ mine: '#003300' })
    })

    it('says when a ticked colour removal is overridden', () => {
      const other = structuredClone(system())
      other.tokens.components = { ...other.tokens.components!, buttonPrimary: 'bg-primary' }
      useProject.getState().setTokens({
        ...tokens(),
        colors: { ...tokens().colors, mine: '#00ff00' },
        components: { ...tokens().components!, buttonPrimary: 'bg-mine' },
      })
      render(<ProposedChange proposal={savedSystemProposal(other)} />)
      expect(screen.queryByText('Kept, still in use')).toBeNull()
      fireEvent.click(
        screen.getByRole('checkbox', { name: 'Keep change to component/buttonPrimary' }),
      )
      expect(screen.getByText('Kept, still in use')).toBeTruthy()
      expect(screen.getByText(/^0 of 2 changes/)).toBeTruthy()
    })

    it('applies only the ticked changes', () => {
      const { before } = switchTo('radius.md')
      expect(tokens()).toEqual({
        ...before.tokens,
        radius: { ...before.tokens.radius, md: '0px' },
      })
      expect(system().history!.at(-1)!.label).toBe('Partly switched to Other')
    })

    it('labels a full switch in the history', () => {
      switchTo()
      expect(system().history!.at(-1)!.label).toBe('Switched to Other')
    })

    it('removes an unused custom colour on restore, and can bring it back', () => {
      applyPreset('brutalist')
      useProject.getState().setTokens({
        ...tokens(),
        colors: { ...tokens().colors, mine: '#00ff00' },
      })
      restoreVersion(system().history![0]!.id)
      expect(tokens().colors.mine).toBeUndefined()
      const saved = system().history!.find((v) => v.label === 'Edits before restore')!
      restoreVersion(saved.id)
      expect(tokens().colors.mine).toBe('#00ff00')
    })

    it('is undone in one step, leaving an edit made just before it', () => {
      const { before } = switchTo()
      useProject.getState().undo()
      expect(system().tokens).toEqual(before.tokens)
      expect(system().history).toEqual(before.history)
    })

    it('can be rolled back from the history', () => {
      const { before } = switchTo()
      restoreVersion(system().history![0]!.id)
      expect(tokens()).toEqual(before.tokens)
    })

    it('lists other systems and opens one for review', () => {
      const current = useProject.getState().project!
      const other = structuredClone(current)
      other.id = 'prj_other'
      other.designSystem.name = 'Other system'
      other.designSystem.tokens.radius.md = '0px'
      const rows = [current, other].map(({ id, updatedAt }) => ({ id, updatedAt }))
      useProjectsList.setState({ projects: rows as ProjectSummary[] })
      useHomeDetails.setState({
        details: {
          [current.id]: { updatedAt: current.updatedAt, project: current },
          [other.id]: { updatedAt: other.updatedAt, project: other },
        },
      })
      render(<PresetsPanel />)
      expect(screen.getByText('Your design systems')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: /^Other/ }))
      expect(useDsEditor.getState().proposal?.title).toBe('Other')
    })

    it('saves a project look and applies it from the library in another project', async () => {
      const save = vi.fn().mockResolvedValue(undefined)
      setBridge({ settings: { save } } as unknown as DvBridge)
      const original = system()
      const draft = structuredClone(original.tokens)
      draft.radius.md = '0px'
      const guidelines = [{ id: 'saved-rule', text: 'Use a single primary action.' }]
      useProject.getState().updateDesignSystem({ tokens: draft, guidelines })
      const button = render(<SaveToLibraryButton system={system()} />)
      fireEvent.click(screen.getByRole('button', { name: 'Save to library' }))
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Save to library' })).toBeEnabled(),
      )
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          designSystemLibrary: [expect.objectContaining({ tokens: draft, guidelines })],
        }),
        expect.objectContaining({ tokens: draft, guidelines }),
      )
      button.unmount()

      const target = useProject.getState().newProject('Another project')
      useProjectsList.setState({ projects: [] })
      render(<PresetsPanel />)
      fireEvent.click(screen.getByRole('button', { name: /^Demo/ }))
      const proposal = useDsEditor.getState().proposal!
      render(<ProposedChange proposal={proposal} />)
      expect(screen.getByText(guidelines[0]!.text)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Apply to all screens' }))
      expect(tokens().radius.md).toBe('0px')
      expect(system().guidelines).toEqual(guidelines)
      expect(system().brief).toEqual(target.designSystem.brief)
      expect(system().history?.at(-1)?.label).toBe('Switched to Demo')
      act(() => useProject.getState().undo())
      expect(system()).toEqual(target.designSystem)
    })

    it('restores the original guidelines after reopening a guidelines-only switch', () => {
      useProjectsList.setState({ projects: [] })
      const current = system()
      const previous = [{ id: 'old-rule', text: 'Use two primary actions.' }]
      useProject.getState().updateDesignSystem({ guidelines: previous })
      // Simulate a project with token-only history from before this change.
      saveVersion('Original')
      useProject.getState().updateDesignSystem({
        history: system().history?.map((version) => ({ ...version, guidelines: undefined })),
      })
      useSettings.setState({
        settings: {
          ...DEFAULT_SETTINGS,
          designSystemLibrary: [{ ...current, name: 'Saved' }],
        },
      })
      render(<PresetsPanel />)
      fireEvent.click(screen.getByRole('button', { name: /^Saved/ }))
      render(<ProposedChange proposal={useDsEditor.getState().proposal!} />)
      fireEvent.click(screen.getByRole('button', { name: 'Apply to all screens' }))
      expect(system().guidelines).toEqual([])
      expect(system().history?.at(-1)?.label).toBe('Switched to Saved')

      act(() => {
        const persisted = JSON.parse(JSON.stringify(useProject.getState().project))
        useProject.getState().load(migrateProject(persisted))
        restoreVersion(system().history![0]!.id)
      })
      expect(system().guidelines).toEqual(previous)
      expect(tokens()).toEqual(current.tokens)
    })

    it('hides the list when there is nothing to switch to', () => {
      useProjectsList.setState({ projects: [] })
      render(<PresetsPanel />)
      expect(screen.queryByText('Your design systems')).toBeNull()
    })
  })

  it('changes one section by prompt and leaves the rest alone', async () => {
    const before = structuredClone(tokens())
    const summary = await changeByPrompt('bolder colours', 'colors')
    expect(summary).toBeTruthy()
    expect(tokens().colors.primary).not.toBe(before.colors.primary)
    expect(tokens().radius).toEqual(before.radius)
  })

  it('makes system options and applies a candidate safely', async () => {
    const groupId = await exploreVariants('warmer', 'colors')
    const group = useProject
      .getState()
      .project!.designSystem.variantGroups.find((g) => g.id === groupId)!
    expect(group.status).toBe('open')
    expect(group.candidates.length).toBeGreaterThan(0)

    // A candidate with junk (as an AI might write) is sanitised on apply.
    const junk = structuredClone(DEFAULT_TOKENS)
    junk.colors.primary = 'red; } body { display: none'
    useProject.getState().updateDesignSystemGroup(groupId, {
      candidates: [{ id: 'cand_x', label: 'Junk', tokens: junk }],
    })
    applyCandidate(groupId, 'cand_x')
    expect(tokens().colors.primary).toMatch(/^#[0-9a-f]{6}$/)
    const resolved = useProject
      .getState()
      .project!.designSystem.variantGroups.find((g) => g.id === groupId)!
    expect(resolved.status).toBe('resolved')
  })

  it('imports a DESIGN.md with guidelines and exports one', () => {
    const r = parseDesignFile(
      '# Acme\n\n## Colors\n- Primary: #e11d48\n\n## Guidelines\n- No stock photos\n',
    )
    applyDesignFile(r)
    expect(tokens().colors.primary).toBe('#e11d48')
    expect(useProject.getState().project!.designSystem.guidelines.map((g) => g.text)).toEqual([
      'No stock photos',
    ])
    expect(designMdText()).toContain('No stock photos')
  })

  it('imports a website through the bridge, stylesheets included', async () => {
    const fetchText = vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      url,
      text: url.endsWith('.css')
        ? ':root{--primary:#0f766e} body{background:#fdfcf9;color:#1c1917}'
        : '<html><head><link rel="stylesheet" href="/site.css"></head></html>',
    }))
    setBridge({ net: { fetchText } } as unknown as DvBridge)
    const r = await importFromUrl('example.com')
    expect(fetchText).toHaveBeenCalledWith('https://example.com/')
    expect(fetchText).toHaveBeenCalledWith('https://example.com/site.css')
    expect(r.tokens.colors.primary).toBe('#0f766e')
    expect(r.tokens.colors.background).toBe('#fdfcf9')
  })
})

describe('history and proposals', () => {
  it('saves a version on every apply and rolls back', async () => {
    applyPreset('playful')
    await changeByPrompt('bolder colours', 'colors')
    const history = useProject.getState().project!.designSystem.history!
    expect(history.map((v) => v.source)).toEqual(['initial', 'preset', 'prompt'])
    restoreVersion(history[0]!.id)
    expect(tokens().colors).toEqual(DEFAULT_TOKENS.colors)
    expect(tokens().radius).toEqual(DEFAULT_TOKENS.radius)
    expect(useProject.getState().project!.designSystem.history!.at(-1)!.source).toBe('restore')
  })

  it('reviews a prompt change before applying it', async () => {
    const before = structuredClone(tokens())
    const p = await proposeChange('bolder colours', 'colors')
    expect(tokens()).toEqual(before)
    applyProposal(p, [])
    expect(tokens()).toEqual(before)
    applyProposal(p, ['colors.primary'])
    expect(tokens().colors.primary).toBe(p.after.colors.primary)
  })

  it('applies only the ticked rows of a proposal', () => {
    const p = presetProposal('midnight')!
    render(<ProposedChange proposal={p} />)
    fireEvent.click(screen.getByLabelText('Keep change to background'))
    fireEvent.click(screen.getByRole('button', { name: /Apply to all/ }))
    expect(tokens().colors.background).toBe(DEFAULT_TOKENS.colors.background)
    expect(tokens().colors.primary).toBe(p.after.colors.primary)
  })
})

describe('design-system editors', () => {
  it('edits a colour and shows its contrast', () => {
    render(<ColorEditor tokens={tokens()} />)
    const input = screen.getByLabelText('primary hex')
    fireEvent.change(input, { target: { value: '#000000' } })
    fireEvent.blur(input)
    expect(tokens().colors.primary).toBe('#000000')
    expect(screen.getAllByText(/:1$/).length).toBeGreaterThan(3)
  })

  it('warns about component classes that will be dropped', () => {
    render(<ComponentEditor tokens={tokens()} />)
    const box = screen.getByLabelText('Card classes')
    fireEvent.change(box, { target: { value: 'rounded-lg bg-surface bg-red-500' } })
    expect(screen.getByRole('alert')).toHaveTextContent('bg-red-500')
    fireEvent.blur(box)
    expect(tokens().components?.card).toBe('rounded-lg bg-surface')
  })

  it('opens the full editor from the panel and previews a preset before applying', async () => {
    render(<DesignSystemPanel />)
    fireEvent.click(screen.getByLabelText('Open design system editor'))
    const dialog = await screen.findByRole('dialog', { name: 'Design system' })
    fireEvent.click(within(dialog).getByRole('button', { name: /^Presets/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: /Midnight/ }))
    expect(within(dialog).getByRole('heading', { name: 'Midnight preset' })).toBeInTheDocument()
    expect(within(dialog).getByText('Not applied yet')).toBeInTheDocument()
    expect(tokens().colors.background).toBe(DEFAULT_TOKENS.colors.background)
    fireEvent.click(within(dialog).getByRole('button', { name: /Apply to all/ }))
    await waitFor(() => expect(tokens().colors.background).toBe('#0b0d12'))
    const history = useProject.getState().project!.designSystem.history!
    expect(history.map((v) => v.label)).toEqual(['Original', 'Midnight preset'])
  })
})
