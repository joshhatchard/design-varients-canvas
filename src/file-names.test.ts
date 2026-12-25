// @vitest-environment node
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * macOS and Windows file systems ignore case, and module resolution tries .ts
 * before .tsx. So `thumbnail.ts` next to `Thumbnail.tsx` makes
 * `import { Thumbnail } from './Thumbnail'` load the wrong file on a Mac
 * (blank window), while Linux CI passes. Keep file stems unique per folder,
 * ignoring case.
 */
function walk(dir: string, out: string[][] = []): string[][] {
  const files: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(m?[jt]sx?|cjs|css|json)$/.test(name)) files.push(name)
  }
  const byStem = new Map<string, Set<string>>()
  for (const f of files) {
    const stem = f.replace(/\.(test|spec)\.[^.]+$/, '').replace(/\.[^.]+$/, '')
    const key = stem.toLowerCase()
    if (!byStem.has(key)) byStem.set(key, new Set())
    byStem.get(key)!.add(stem)
  }
  for (const stems of byStem.values()) if (stems.size > 1) out.push([dir, ...stems])
  return out
}

describe('file names', () => {
  it('has no two modules in one folder whose names differ only by case', () => {
    expect(walk(join(__dirname))).toEqual([])
  })
})
