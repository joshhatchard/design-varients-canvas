import type { AIRunRequest, AIRunResult, AIStreamEvent } from '@shared/types/ai'
import { makeRunDir, onLines, removeDir, spawnCli } from './cli'
import type { CliStreamParser } from './streams'

/**
 * Shared plumbing for CLI providers: make an empty run directory, let the
 * provider write its input files there, spawn the CLI, stream stdout through
 * the parser, and turn the outcome into stream events. Cancellation kills the
 * process tree; the directory is always removed.
 */
export async function runCliProvider(args: {
  req: AIRunRequest
  onEvent: (e: AIStreamEvent) => void
  signal: AbortSignal
  name: string
  bin: string
  parser: CliStreamParser
  /** Build the argument list; may write files into `dir`. */
  prepare: (dir: string) => Promise<{ args: string[]; stdin: string }>
}): Promise<AIRunResult> {
  const { req, onEvent, signal } = args
  if (signal.aborted) {
    onEvent({ runId: req.runId, type: 'cancelled' })
    throw new DOMException('Cancelled', 'AbortError')
  }
  const dir = await makeRunDir('dv-ai-')
  try {
    const { args: argv, stdin } = await args.prepare(dir)
    const child = await spawnCli(args.bin, argv, dir, signal)
    onEvent({ runId: req.runId, type: 'start' })
    let stderr = ''
    onLines(child.stdout, (line) => {
      const t = args.parser.line(line)
      if (t) onEvent({ runId: req.runId, type: 'delta', text: t })
    })
    child.stderr.on('data', (d: Buffer) => {
      stderr += d.toString('utf8')
      if (stderr.length > 64_000) stderr = stderr.slice(-32_000)
    })
    const code = await new Promise<number | null>((resolve) => {
      child.on('error', (err) => {
        stderr += `\n${err.message}`
        resolve(null)
      })
      // 'close' fires after stdio ends, so every line has been parsed.
      child.on('close', (c) => resolve(c))
      child.stdin.end(stdin)
    })
    if (signal.aborted) {
      onEvent({ runId: req.runId, type: 'cancelled' })
      throw new DOMException('Cancelled', 'AbortError')
    }
    const out = args.parser.finish(code, stderr)
    if (out.error) {
      const message = notFoundHint(out.error, args.name)
      onEvent({ runId: req.runId, type: 'error', message })
      throw new Error(message)
    }
    onEvent({ runId: req.runId, type: 'done', text: out.text, usage: out.usage })
    return { runId: req.runId, text: out.text, usage: out.usage }
  } finally {
    await removeDir(dir)
  }
}

function notFoundHint(message: string, name: string): string {
  if (/ENOENT|not recognized as an internal or external command|command not found/i.test(message))
    return `${name} CLI not found. Install it or set its path in Settings → AI.`
  return message
}
