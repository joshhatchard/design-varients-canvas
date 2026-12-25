import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { summarizeUsage, type UsageRecord } from '@shared/ai/usage'
import { DEFAULT_SETTINGS } from '@shared/types'
import { setBridge } from '../../platform'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import { SettingsDialog } from './SettingsDialog'
import { createFakeBridge } from './test-utils'
import { compactNumber, formatCost, formatTotalTime } from './usage-format'

const NOW = Date.parse('2026-12-25T12:00:00Z')
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString()

const records: UsageRecord[] = [
  {
    at: hoursAgo(1),
    runId: 'a',
    purpose: 'screen',
    provider: 'claude-code',
    ok: true,
    durationMs: 40_000,
    inputTokens: 3000,
    outputTokens: 9000,
  },
  {
    at: hoursAgo(2),
    runId: 'b',
    purpose: 'screen',
    provider: 'anthropic',
    requestedProvider: 'claude-code',
    ok: true,
    durationMs: 20_000,
    inputTokens: 2000,
    outputTokens: 6000,
    costUsd: 0.42,
  },
  {
    at: hoursAgo(3),
    runId: 'c',
    purpose: 'element',
    provider: 'claude-code',
    ok: false,
    errorKind: 'usage-limit',
    durationMs: 1_000,
  },
  {
    at: hoursAgo(24 * 3),
    runId: 'd',
    purpose: 'design-system',
    provider: 'codex',
    ok: true,
    durationMs: 60_000,
  },
  {
    at: hoursAgo(24 * 30),
    runId: 'e',
    purpose: 'chat',
    provider: 'codex',
    ok: true,
    durationMs: 5_000,
  },
]

let bridge: ReturnType<typeof createFakeBridge>
let cleared = false

beforeEach(() => {
  cleared = false
  bridge = createFakeBridge()
  bridge.ai.usage = async () => summarizeUsage(cleared ? [] : records, NOW)
  bridge.ai.clearUsage = async () => {
    cleared = true
  }
  setBridge(bridge)
  useSettings.setState({ settings: structuredClone(DEFAULT_SETTINGS), providers: [], loaded: true })
  useUI.setState({ settings: { open: true, tab: 'usage' } })
})
afterEach(() => {
  cleanup()
  setBridge(null)
})

describe('Usage settings', () => {
  it('shows totals for the last day, week and all time', async () => {
    render(<SettingsDialog />)
    const totals = await screen.findByTestId('usage-totals')
    // Default range is the last week: 4 runs, 1 failed.
    expect(within(totals).getByText('4')).toBeInTheDocument()
    expect(within(totals).getByText('1 failed')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Last day' }))
    expect(within(totals).getByText('3')).toBeInTheDocument()
    expect(within(totals).getByText('$0.42')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    expect(within(totals).getByText('5')).toBeInTheDocument()
  })

  it('breaks usage down and lists recent runs with fallbacks and failures', async () => {
    render(<SettingsDialog />)
    const recent = await screen.findByTestId('usage-recent')
    expect(within(recent).getAllByRole('listitem')).toHaveLength(5)
    expect(within(recent).getByText(/fallback from Claude Code/)).toBeInTheDocument()
    expect(within(recent).getByText(/usage limit/)).toBeInTheDocument()
    expect(screen.getAllByText('Element variants')).toHaveLength(2)
    expect(screen.getByRole('cell', { name: 'Codex' })).toBeInTheDocument()
  })

  it('clears history after confirming', async () => {
    render(<SettingsDialog />)
    await screen.findByTestId('usage-recent')
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }))
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Clear usage history?' })).getByRole('button', {
        name: 'Clear history',
      }),
    )
    expect(await screen.findByText('No AI runs yet')).toBeInTheDocument()
    expect(cleared).toBe(true)
  })

  it('explains when the bridge has no usage log', async () => {
    bridge.ai.usage = undefined
    render(<SettingsDialog />)
    expect(screen.getByText("Usage isn't available here yet")).toBeInTheDocument()
  })

  it('formats numbers', () => {
    expect(compactNumber(999)).toBe('999')
    expect(compactNumber(1234)).toBe('1.2k')
    expect(compactNumber(56_000)).toBe('56k')
    expect(compactNumber(2_500_000)).toBe('2.5M')
    expect(formatTotalTime(4200)).toBe('4s')
    expect(formatTotalTime(95_000)).toBe('1m 35s')
    expect(formatTotalTime(7_200_000)).toBe('2h 0m')
    expect(formatCost(0)).toBe('$0')
    expect(formatCost(0.004)).toBe('<$0.01')
    expect(formatCost(1.5)).toBe('$1.50')
  })
})
