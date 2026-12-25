import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { UsageLog, type UsageRecord } from '@shared/ai/usage'

/**
 * Usage log persisted as a small JSON file next to the app's other data
 * (Electron userData). Writes are batched; a broken file starts a fresh log.
 */
export async function openUsageLog(file: string, max = 2000): Promise<UsageLog> {
  let initial: UsageRecord[] = []
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8')) as unknown
    if (Array.isArray(parsed)) initial = parsed as UsageRecord[]
  } catch {
    // missing or unreadable: start empty
  }
  let timer: ReturnType<typeof setTimeout> | null = null
  let latest: UsageRecord[] = initial
  const flush = async () => {
    timer = null
    try {
      await mkdir(dirname(file), { recursive: true })
      const tmp = `${file}.tmp`
      await writeFile(tmp, JSON.stringify(latest), 'utf8')
      await rename(tmp, file)
    } catch {
      // usage is best-effort; never break a generation over it
    }
  }
  return new UsageLog(initial, {
    max,
    persist: (records) => {
      latest = [...records]
      timer ??= setTimeout(() => void flush(), 1500)
    },
  })
}

/** Where the desktop app keeps the log, or null outside Electron (tests). */
export async function defaultUsageFile(): Promise<string | null> {
  try {
    const electron = (await import('electron')) as unknown as {
      app?: { getPath(name: string): string }
    }
    const dir = electron.app?.getPath('userData')
    return dir ? join(dir, 'ai-usage.json') : null
  } catch {
    return null
  }
}
