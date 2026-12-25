import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Helpers for running the user's locally installed CLIs (`claude`, `codex`).
 *
 * - GUI apps on macOS don't inherit the login shell's PATH, so we ask the
 *   login shell for it once and add common install locations.
 * - Each run gets a fresh empty working directory, so no project's hooks,
 *   MCP servers or instruction files are picked up, and the CLI can't see any
 *   of the user's files.
 * - We never read, copy or pass credentials. The CLI uses whatever login the
 *   user set up themselves.
 */

const isWin = process.platform === 'win32'

function commonBinDirs(): string[] {
  const home = homedir()
  if (isWin) {
    const appData = process.env.APPDATA ?? join(home, 'AppData', 'Roaming')
    const local = process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')
    return [
      join(appData, 'npm'),
      join(home, '.local', 'bin'),
      join(local, 'Programs', 'claude'),
      join(home, '.bun', 'bin'),
      join(home, '.volta', 'bin'),
    ]
  }
  return [
    join(home, '.local', 'bin'),
    join(home, '.claude', 'local'),
    join(home, '.npm-global', 'bin'),
    join(home, '.bun', 'bin'),
    join(home, '.volta', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/usr/bin',
  ]
}

let loginPath: Promise<string | null> | null = null

/** PATH as the user's login shell sees it (macOS/Linux GUI apps start with a minimal PATH). */
function loginShellPath(): Promise<string | null> {
  if (isWin) return Promise.resolve(null)
  loginPath ??= new Promise((resolve) => {
    const shell = process.env.SHELL || '/bin/zsh'
    execFile(
      shell,
      ['-ilc', 'printf "__DV_PATH__%s__DV_END__" "$PATH"'],
      { timeout: 5000, env: { ...process.env, DISABLE_AUTO_UPDATE: 'true' } },
      (err, stdout) => {
        const m = /__DV_PATH__(.*)__DV_END__/.exec(stdout ?? '')
        resolve(err && !m ? null : (m?.[1] ?? null))
      },
    )
  })
  return loginPath
}

export async function augmentedEnv(): Promise<NodeJS.ProcessEnv> {
  const sep = isWin ? ';' : ':'
  const parts = [
    ...((await loginShellPath())?.split(sep) ?? []),
    ...(process.env.PATH ?? '').split(sep),
    ...commonBinDirs(),
  ].filter(Boolean)
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: [...new Set(parts)].join(sep) }
  // Never let an Electron-specific variable change how the CLI's own Node runs.
  delete env.ELECTRON_RUN_AS_NODE
  delete env.NODE_OPTIONS
  return env
}

/**
 * Quote one argument for cmd.exe (Windows needs `shell: true` to run the
 * `claude.cmd` / `codex.cmd` shims). Our args are flags, file paths and short
 * values; prompts always go through stdin or a file, never the command line.
 */
export function quoteWinArg(arg: string): string {
  if (arg === '') return '""'
  if (!/[\s"&|<>^%!()]/.test(arg)) return arg
  return `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`
}

export interface CliResult {
  code: number | null
  stdout: string
  stderr: string
}

/** Run a short CLI command (version, auth status) and collect its output. */
export async function runCli(bin: string, args: string[], timeoutMs = 10_000): Promise<CliResult> {
  const env = await augmentedEnv()
  return new Promise((resolve) => {
    const child = spawn(isWin ? quoteWinArg(bin) : bin, isWin ? args.map(quoteWinArg) : args, {
      env,
      shell: isWin,
      windowsHide: true,
      cwd: tmpdir(),
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => killTree(child.pid), timeoutMs)
    child.stdout.on('data', (d: Buffer) => (stdout += d.toString('utf8')))
    child.stderr.on('data', (d: Buffer) => (stderr += d.toString('utf8')))
    child.on('error', (err) => {
      clearTimeout(timer)
      resolve({ code: null, stdout, stderr: stderr || err.message })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, stdout, stderr })
    })
  })
}

export async function cliVersion(bin: string): Promise<string | null> {
  const r = await runCli(bin, ['--version'])
  if (r.code !== 0) return null
  return r.stdout.trim().split('\n')[0]?.trim() || null
}

/** Kill a process and its children (on Windows the shell wrapper would otherwise survive). */
export function killTree(pid: number | undefined): void {
  if (!pid) return
  if (isWin) {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    return
  }
  try {
    process.kill(pid, 'SIGTERM')
  } catch {
    // already gone
  }
}

/** Make the empty per-run working directory. */
export function makeRunDir(prefix: string): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix))
}

export async function spawnCli(
  bin: string,
  args: string[],
  dir: string,
  signal: AbortSignal,
): Promise<ChildProcessWithoutNullStreams> {
  const env = await augmentedEnv()
  const child = spawn(isWin ? quoteWinArg(bin) : bin, isWin ? args.map(quoteWinArg) : args, {
    env,
    cwd: dir,
    shell: isWin,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const onAbort = () => killTree(child.pid)
  if (signal.aborted) onAbort()
  else signal.addEventListener('abort', onAbort, { once: true })
  child.on('close', () => signal.removeEventListener('abort', onAbort))
  // A CLI that exits before reading stdin makes writes fail with EPIPE; the
  // exit code tells the real story, so don't crash the main process.
  child.stdin.on('error', () => {})
  return child
}

export function removeDir(dir: string): Promise<void> {
  return rm(dir, { recursive: true, force: true }).catch(() => {})
}

/** Split a stream into lines (handles \r\n and a final unterminated line). */
export function onLines(stream: NodeJS.ReadableStream, cb: (line: string) => void): void {
  let buf = ''
  stream.on('data', (chunk: Buffer) => {
    buf += chunk.toString('utf8')
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      cb(buf.slice(0, nl).replace(/\r$/, ''))
      buf = buf.slice(nl + 1)
    }
  })
  stream.on('end', () => {
    if (buf) cb(buf.replace(/\r$/, ''))
    buf = ''
  })
}
