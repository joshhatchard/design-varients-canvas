/**
 * Ruler tick maths. A ruler covers screen pixels [0, length) starting at
 * canvas coordinate `origin` at `zoom`. Major ticks carry labels and are at
 * least `minGap` screen pixels apart, on a 1/2/5 × 10ⁿ step.
 */
export interface Tick {
  /** Screen-space offset along the ruler. */
  at: number
  /** Canvas coordinate. */
  value: number
  major: boolean
}

export function niceStep(rawStep: number): number {
  if (rawStep <= 0 || !Number.isFinite(rawStep)) return 1
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)))
  for (const m of [1, 2, 5, 10]) if (m * pow >= rawStep) return m * pow
  return 10 * pow
}

export function rulerTicks(origin: number, zoom: number, length: number, minGap = 64): Tick[] {
  const step = niceStep(minGap / zoom)
  const mantissa = Math.round(step / Math.pow(10, Math.floor(Math.log10(step))))
  const minor = step / (mantissa === 2 ? 4 : 5)
  const first = Math.floor(origin / minor) * minor
  const last = origin + length / zoom
  const ticks: Tick[] = []
  for (let v = first, i = 0; v <= last && i < 2000; v += minor, i++) {
    const value = Math.round(v * 1000) / 1000
    const at = (value - origin) * zoom
    if (at < 0) continue
    const major = Math.abs(value / step - Math.round(value / step)) < 1e-6
    ticks.push({ at, value, major })
  }
  return ticks
}
