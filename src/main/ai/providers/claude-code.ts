import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  AIEffort,
  AIImageInput,
  AIProvider,
  AIRunResult,
  ProviderStatus,
} from '@shared/types/ai'
import { cliVersion, runCli } from '../cli'
import { runCliProvider } from '../run-cli'
import { createClaudeStreamParser } from '../streams'

/**
 * Runs the user's own Claude Code CLI in print mode with streaming JSON
 * (flags checked against Claude Code 2.1 and code.claude.com/docs/en/headless):
 *
 *   claude -p --output-format stream-json --verbose --include-partial-messages
 *          --system-prompt-file <file> --tools "" --no-session-persistence
 *          --strict-mcp-config --disable-slash-commands [--model m] [--effort e]
 *          [--input-format stream-json]        (prompt on stdin)
 *
 * - Auth is whatever the user logged into locally. We don't use `--bare`
 *   because bare mode ignores the user's subscription login.
 * - `--tools ""` turns every built-in tool off, `--strict-mcp-config` skips
 *   MCP servers, and the run's working directory is an empty temp folder, so
 *   a run can't touch the user's files and no project hooks load.
 * - The system prompt goes through a file (it is long, and Windows needs a
 *   shell, where long quoted arguments break).
 * - With images, stdin carries one stream-json user message with image blocks.
 */
export function claudeArgs(opts: {
  systemFile: string
  model?: string
  effort?: AIEffort
  withImages?: boolean
  extraArgs?: string[]
}): string[] {
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--system-prompt-file',
    opts.systemFile,
    '--tools',
    '',
    '--no-session-persistence',
    '--strict-mcp-config',
    '--disable-slash-commands',
    ...(opts.withImages ? ['--input-format', 'stream-json'] : []),
    ...(opts.model ? ['--model', opts.model] : []),
    ...(opts.effort ? ['--effort', opts.effort] : []),
    ...(opts.extraArgs ?? []),
  ]
}

/** stdin for a run: plain text, or a stream-json user message when there are images. */
export function claudeStdin(prompt: string, images?: AIImageInput[]): string {
  if (!images?.length) return prompt
  const content = [
    ...images.map((img) => ({
      type: 'image',
      source: { type: 'base64', media_type: img.mediaType, data: img.data },
    })),
    { type: 'text', text: prompt },
  ]
  return JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n'
}

/**
 * Read `claude auth status --json`. Only the CLI's own report is used; we
 * never open its credential store. Returns undefined when it can't tell.
 */
export function parseClaudeAuthStatus(stdout: string): boolean | undefined {
  try {
    const s = JSON.parse(stdout.trim()) as {
      loggedIn?: unknown
      authMethod?: unknown
      apiProvider?: unknown
    }
    if (s.loggedIn === true) return true
    // Bedrock / Vertex / Foundry users authenticate with their cloud; the CLI
    // may report loggedIn false while runs still work.
    if (s.apiProvider && s.apiProvider !== 'firstParty') return undefined
    if (s.loggedIn === false) return false
  } catch {
    // Older CLIs print text or have no `auth status`.
  }
  return undefined
}

const LABEL = 'Claude Code (your login)'
const INSTALL =
  'Claude Code CLI not found. Install it from claude.com/claude-code, run `claude` once in a terminal to sign in, or set its path in Settings → AI.'

export function createClaudeCodeProvider(opts: {
  binary: () => string
  model: () => string | undefined
  extraArgs?: () => string[]
}): AIProvider {
  return {
    id: 'claude-code',
    label: LABEL,
    async detect(): Promise<ProviderStatus> {
      const bin = opts.binary()
      const version = await cliVersion(bin)
      if (!version)
        return {
          id: 'claude-code',
          label: LABEL,
          available: false,
          installed: false,
          detail: INSTALL,
        }
      const auth = await runCli(bin, ['auth', 'status', '--json'])
      // Exits non-zero when signed out, so read stdout whatever the exit code.
      const signedIn = parseClaudeAuthStatus(auth.stdout)
      return {
        id: 'claude-code',
        label: LABEL,
        available: signedIn !== false,
        installed: true,
        signedIn,
        version,
        detail:
          signedIn === false
            ? 'Claude Code is installed but not signed in. Run `claude` in a terminal and sign in, then check again.'
            : undefined,
      }
    },
    run(req, onEvent, signal): Promise<AIRunResult> {
      return runCliProvider({
        req,
        onEvent,
        signal,
        name: 'Claude Code',
        bin: opts.binary(),
        parser: createClaudeStreamParser(),
        prepare: async (dir) => {
          const systemFile = join(dir, 'system-prompt.txt')
          await writeFile(systemFile, req.system, 'utf8')
          return {
            args: claudeArgs({
              systemFile,
              model: req.model ?? opts.model(),
              effort: req.effort,
              withImages: !!req.images?.length,
              extraArgs: opts.extraArgs?.(),
            }),
            stdin: claudeStdin(req.prompt, req.images),
          }
        },
      })
    },
  }
}
