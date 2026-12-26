import type { AIPurpose } from '@shared/types'

/** 1234 -> "1.2k", 2_500_000 -> "2.5M". */
export function compactNumber(n: number): string {
  if (n < 1000) return String(Math.round(n))
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`
  return `${(n / 1_000_000).toFixed(1)}M`
}

/** 0 -> "0s", 4200 -> "4s", 95_000 -> "1m 35s", 7_200_000 -> "2h 0m". */
export function formatTotalTime(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

export function formatCost(usd: number): string {
  if (usd === 0) return '$0'
  if (usd < 0.01) return '<$0.01'
  return `$${usd.toFixed(2)}`
}

export const PURPOSE_LABELS: Record<AIPurpose, string> = {
  plan: 'Planning variants',
  screen: 'New screens',
  screenshot: 'Screens from screenshots',
  edit: 'Screen edits',
  element: 'Element variants',
  'element-edit': 'Element edits',
  microflow: 'Microflow ways',
  'design-system': 'Design system',
  repair: 'Token fixes',
  interview: 'Interviews',
  intent: 'Understanding requests',
  chat: 'Chat',
  test: 'Connection tests',
  other: 'Other',
}
