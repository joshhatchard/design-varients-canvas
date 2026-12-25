import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/**
 * Helpers for running the user's locally installed CLIs. GUI apps on macOS
 * don't inherit the login shell PATH, so we resolve common install locations.
 */
export function augmentedEnv(): NodeJS.ProcessEnv {
  const home = process.env.HOME ?? process.env.USERPROFILE ?? ''
  const extra =
    process.platform === 'win32'
      ? [`${process.env.APPDATA}\\npm`, `${home}\\.local\\bin`]
      : [
          '/opt/homebrew/bin',
          '/usr/local/bin',
          `${home}/.local/bin`,
          `${home}/.npm-global/bin`,
          `${home}/.claude/local`,
        ]
  const sep = process.platform === 'win32' ? ';' : ':'
  return { ...process.env, PATH: [process.env.PATH ?? '', ...extra].join(sep) }
}

export async function cliVersion(bin: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(bin, ['--version'], {
      env: augmentedEnv(),
      timeout: 10_000,
      shell: process.platform === 'win32',
    })
    return stdout.trim().split('\n')[0] ?? ''
  } catch {
    return null
  }
}

export function spawnCli(
  bin: string,
  args: string[],
  signal: AbortSignal,
): ChildProcessWithoutNullStreams {
  const child = spawn(bin, args, {
    env: augmentedEnv(),
    shell: process.platform === 'win32',
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const onAbort = () => child.kill()
  signal.addEventListener('abort', onAbort, { once: true })
  child.on('exit', () => signal.removeEventListener('abort', onAbort))
  return child
}

/** Split a stream into lines. */
export function onLines(stream: NodeJS.ReadableStream, cb: (line: string) => void): void {
  let buf = ''
  stream.on('data', (chunk: Buffer) => {
    buf += chunk.toString('utf8')
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      cb(buf.slice(0, nl))
      buf = buf.slice(nl + 1)
    }
  })
  stream.on('end', () => buf && cb(buf))
}
