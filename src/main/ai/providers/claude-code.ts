import type { AIProvider, AIRunResult, ProviderStatus } from '@shared/types/ai'
import { cliVersion, onLines, spawnCli } from '../cli'

/**
 * Runs the user's own Claude Code CLI in print mode with streaming JSON:
 *   claude -p --output-format stream-json --verbose --include-partial-messages
 *          --system-prompt <system> [--model m]   (prompt on stdin)
 * Auth is whatever the user has logged into locally. No tools are needed, so we
 * disallow them to keep runs fast and side-effect free.
 */
export function createClaudeCodeProvider(opts: {
  binary: () => string
  model: () => string | undefined
  extraArgs?: () => string[]
}): AIProvider {
  const label = 'Claude Code (your login)'
  return {
    id: 'claude-code',
    label,
    async detect(): Promise<ProviderStatus> {
      const version = await cliVersion(opts.binary())
      return version
        ? { id: 'claude-code', label, available: true, version }
        : {
            id: 'claude-code',
            label,
            available: false,
            detail:
              'Claude Code CLI not found. Install it (npm i -g @anthropic-ai/claude-code), run `claude` once to log in, or set its path in Settings → AI.',
          }
    },
    run(req, onEvent, signal): Promise<AIRunResult> {
      return new Promise((resolve, reject) => {
        const args = [
          '-p',
          '--output-format',
          'stream-json',
          '--verbose',
          '--include-partial-messages',
          '--system-prompt',
          req.system,
          '--disallowedTools',
          'Bash,Edit,Write,Read,Glob,Grep,WebFetch,WebSearch,Task',
          ...((req.model ?? opts.model()) ? ['--model', (req.model ?? opts.model())!] : []),
          ...(opts.extraArgs?.() ?? []),
        ]
        const child = spawnCli(opts.binary(), args, signal)
        let text = ''
        let finalText: string | null = null
        let costUsd: number | undefined
        let stderr = ''
        onEvent({ runId: req.runId, type: 'start' })
        onLines(child.stdout, (line) => {
          if (!line.trim()) return
          let msg: Record<string, unknown>
          try {
            msg = JSON.parse(line)
          } catch {
            return
          }
          if (msg.type === 'stream_event') {
            const ev = msg.event as { type?: string; delta?: { type?: string; text?: string } }
            if (
              ev?.type === 'content_block_delta' &&
              ev.delta?.type === 'text_delta' &&
              ev.delta.text
            ) {
              text += ev.delta.text
              onEvent({ runId: req.runId, type: 'delta', text: ev.delta.text })
            }
          } else if (msg.type === 'result') {
            finalText = typeof msg.result === 'string' ? msg.result : null
            costUsd = typeof msg.total_cost_usd === 'number' ? msg.total_cost_usd : undefined
            if (msg.is_error) stderr += String(msg.result ?? 'Claude Code error')
          }
        })
        child.stderr.on('data', (d: Buffer) => (stderr += d.toString()))
        child.on('error', (err) => reject(err))
        child.on('close', (code) => {
          if (signal.aborted) {
            onEvent({ runId: req.runId, type: 'cancelled' })
            return reject(new DOMException('Cancelled', 'AbortError'))
          }
          if (code !== 0 && !finalText) {
            const message = stderr.trim() || `claude exited with code ${code}`
            onEvent({ runId: req.runId, type: 'error', message })
            return reject(new Error(message))
          }
          const out = finalText ?? text
          onEvent({ runId: req.runId, type: 'done', text: out, usage: { costUsd } })
          resolve({ runId: req.runId, text: out, usage: { costUsd } })
        })
        child.stdin.write(req.prompt)
        child.stdin.end()
      })
    },
  }
}
