import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AIEffort, AIProvider, AIRunResult, ProviderStatus } from '@shared/types/ai'
import { cliVersion, runCli } from '../cli'
import { runCliProvider } from '../run-cli'
import { createCodexStreamParser } from '../streams'

/**
 * Runs the user's own Codex CLI non-interactively with JSONL events
 * (flags checked against codex-cli 0.180 and OpenAI's non-interactive docs):
 *
 *   codex exec --json --skip-git-repo-check --sandbox read-only --ephemeral
 *              --color never -C <empty dir> [-m model] [--effort e]
 *              [--image=<file> ...] -          (prompt on stdin)
 *
 * - Text streams from agent_message items (see streams.ts).
 * - `codex exec` has no system-prompt flag, so the system prompt is sent first
 *   in the same stdin message, clearly delimited.
 * - Read-only sandbox in an empty directory: nothing of the user's is visible
 *   or writable, and `--ephemeral` keeps no session files.
 */
export function codexArgs(opts: {
  dir: string
  model?: string
  effort?: AIEffort
  imageFiles?: string[]
  extraArgs?: string[]
}): string[] {
  return [
    'exec',
    '--json',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    '--ephemeral',
    '--color',
    'never',
    '-C',
    opts.dir,
    ...(opts.model ? ['-m', opts.model] : []),
    ...(opts.effort ? ['--effort', opts.effort] : []),
    ...(opts.imageFiles ?? []).map((f) => `--image=${f}`),
    ...(opts.extraArgs ?? []),
    '-',
  ]
}

export function codexStdin(system: string, prompt: string): string {
  return `<instructions>
${system}
</instructions>

Answer the task below directly in your final message. Do not run commands, read or write files, or browse.

<task>
${prompt}
</task>
`
}

/** Read `codex login status` (text). Undefined when the output is unrecognised. */
export function parseCodexLoginStatus(output: string): boolean | undefined {
  if (/not logged in|logged out|no credentials/i.test(output)) return false
  if (/logged in/i.test(output)) return true
  return undefined
}

const LABEL = 'Codex (your login)'
const INSTALL =
  'Codex CLI not found. Install it (npm i -g @openai/codex), run `codex login` in a terminal, or set its path in Settings → AI.'

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' } as const

export function createCodexProvider(opts: {
  binary: () => string
  model: () => string | undefined
  extraArgs?: () => string[]
}): AIProvider {
  return {
    id: 'codex',
    label: LABEL,
    async detect(): Promise<ProviderStatus> {
      const bin = opts.binary()
      const version = await cliVersion(bin)
      if (!version)
        return { id: 'codex', label: LABEL, available: false, installed: false, detail: INSTALL }
      const status = await runCli(bin, ['login', 'status'])
      const signedIn = parseCodexLoginStatus(`${status.stdout}\n${status.stderr}`)
      return {
        id: 'codex',
        label: LABEL,
        available: signedIn !== false,
        installed: true,
        signedIn,
        version,
        detail:
          signedIn === false
            ? 'Codex is installed but not signed in. Run `codex login` in a terminal, then check again.'
            : undefined,
      }
    },
    run(req, onEvent, signal): Promise<AIRunResult> {
      return runCliProvider({
        req,
        onEvent,
        signal,
        name: 'Codex',
        bin: opts.binary(),
        parser: createCodexStreamParser(),
        prepare: async (dir) => {
          const imageFiles = await Promise.all(
            (req.images ?? []).map(async (img, i) => {
              const file = join(dir, `image-${i + 1}.${EXT[img.mediaType]}`)
              await writeFile(file, Buffer.from(img.data, 'base64'))
              return file
            }),
          )
          return {
            args: codexArgs({
              dir,
              model: req.model ?? opts.model(),
              effort: req.effort,
              imageFiles,
              extraArgs: opts.extraArgs?.(),
            }),
            stdin: codexStdin(req.system, req.prompt),
          }
        },
      })
    },
  }
}
