import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AIProvider, AIRunResult, ProviderStatus } from '@shared/types/ai'
import { cliVersion, onLines, spawnCli } from '../cli'

/**
 * Runs the user's own Codex CLI non-interactively:
 *   codex exec --skip-git-repo-check --sandbox read-only --output-last-message <file> -
 * The system prompt is prepended to the prompt (codex exec has no separate
 * system flag). Streaming is best-effort from stdout; the final answer is read
 * from the --output-last-message file.
 * TODO(ai-engine workstream): switch to `--json` events for true token streaming.
 */
export function createCodexProvider(opts: {
  binary: () => string
  model: () => string | undefined
  extraArgs?: () => string[]
}): AIProvider {
  const label = 'Codex (your login)'
  return {
    id: 'codex',
    label,
    async detect(): Promise<ProviderStatus> {
      const version = await cliVersion(opts.binary())
      return version
        ? { id: 'codex', label, available: true, version }
        : {
            id: 'codex',
            label,
            available: false,
            detail:
              'Codex CLI not found. Install it (npm i -g @openai/codex), run `codex login`, or set its path in Settings → AI.',
          }
    },
    async run(req, onEvent, signal): Promise<AIRunResult> {
      const dir = await mkdtemp(join(tmpdir(), 'dv-codex-'))
      const outFile = join(dir, 'last.txt')
      try {
        const model = req.model ?? opts.model()
        const args = [
          'exec',
          '--skip-git-repo-check',
          '--sandbox',
          'read-only',
          '--output-last-message',
          outFile,
          ...(model ? ['-m', model] : []),
          ...(opts.extraArgs?.() ?? []),
          '-',
        ]
        const child = spawnCli(opts.binary(), args, signal)
        onEvent({ runId: req.runId, type: 'start' })
        let stderr = ''
        onLines(child.stdout, (line) =>
          onEvent({ runId: req.runId, type: 'delta', text: line + '\n' }),
        )
        child.stderr.on('data', (d: Buffer) => (stderr += d.toString()))
        const code: number | null = await new Promise((resolve, reject) => {
          child.on('error', reject)
          child.on('close', resolve)
          child.stdin.write(`${req.system}\n\n---\n\n${req.prompt}`)
          child.stdin.end()
        })
        if (signal.aborted) {
          onEvent({ runId: req.runId, type: 'cancelled' })
          throw new DOMException('Cancelled', 'AbortError')
        }
        const text = await readFile(outFile, 'utf8').catch(() => '')
        if (code !== 0 && !text) {
          const message = stderr.trim() || `codex exited with code ${code}`
          onEvent({ runId: req.runId, type: 'error', message })
          throw new Error(message)
        }
        onEvent({ runId: req.runId, type: 'done', text })
        return { runId: req.runId, text }
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    },
  }
}
