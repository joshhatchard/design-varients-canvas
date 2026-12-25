// @vitest-environment node
import { chmod, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AIStreamEvent } from '@shared/types/ai'
import {
  claudeArgs,
  createClaudeCodeProvider,
  parseClaudeAuthStatus,
} from './providers/claude-code'
import { codexArgs, createCodexProvider, parseCodexLoginStatus } from './providers/codex'
import { quoteWinArg } from './cli'

/**
 * End-to-end tests of the CLI providers against fake `claude` / `codex`
 * executables (small Node scripts). They check the real spawn, stdin,
 * streaming, error and cancel paths without calling any AI.
 */

const FAKE_CLAUDE = `#!/usr/bin/env node
const fs = require('fs')
const args = process.argv.slice(2)
if (args[0] === '--version') { console.log('2.1.358 (Claude Code)'); process.exit(0) }
if (args[0] === 'auth') { const ok = process.env.FAKE_LOGGED_IN === '1'; console.log(JSON.stringify({ loggedIn: ok, authMethod: ok ? 'claude.ai' : 'none', apiProvider: 'firstParty' })); process.exit(ok ? 0 : 1) }
let stdin = ''
process.stdin.on('data', (d) => (stdin += d))
process.stdin.on('end', () => {
  const i = args.indexOf('--system-prompt-file')
  const system = i >= 0 ? fs.readFileSync(args[i + 1], 'utf8') : null
  fs.writeFileSync(process.env.FAKE_LOG, JSON.stringify({ args, stdin, cwd: process.cwd(), system, files: fs.readdirSync(process.cwd()) }))
  if (process.env.FAKE_HANG) { setTimeout(() => {}, 60000); return }
  const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
  if (process.env.FAKE_AUTH_FAIL) {
    out({ type: 'assistant', parent_tool_use_id: null, message: { model: '<synthetic>', content: [{ type: 'text', text: 'Not logged in · Please run /login' }] } })
    out({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' })
    process.exit(1)
  }
  out({ type: 'system', subtype: 'init' })
  out({ type: 'stream_event', parent_tool_use_id: null, event: { type: 'message_start' } })
  for (const t of ['<screen name="Fake">', '<main class="bg-background">', 'Hi</main></screen>'])
    out({ type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } })
  out({ type: 'result', subtype: 'success', is_error: false, result: '<screen name="Fake"><main class="bg-background">Hi</main></screen>', total_cost_usd: 0.01 })
})
`

const FAKE_CODEX = `#!/usr/bin/env node
const fs = require('fs')
const args = process.argv.slice(2)
if (args[0] === '--version') { console.log('codex-cli 0.180.0'); process.exit(0) }
if (args[0] === 'login') { const ok = process.env.FAKE_LOGGED_IN === '1'; console.log(ok ? 'Logged in using ChatGPT' : 'Not logged in'); process.exit(ok ? 0 : 1) }
let stdin = ''
process.stdin.on('data', (d) => (stdin += d))
process.stdin.on('end', () => {
  const images = args.filter((a) => a.startsWith('--image=')).map((a) => fs.statSync(a.slice(8)).size)
  fs.writeFileSync(process.env.FAKE_LOG, JSON.stringify({ args, stdin, cwd: process.cwd(), images }))
  const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
  out({ type: 'thread.started', thread_id: 't' })
  out({ type: 'item.updated', item: { id: 'i1', type: 'agent_message', text: '{"ok":' } })
  out({ type: 'item.completed', item: { id: 'i1', type: 'agent_message', text: '{"ok": true}' } })
  out({ type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 5 } })
})
`

const posix = process.platform !== 'win32'
let dir = ''
let claudeBin = ''
let codexBin = ''
let log = ''

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dv-fake-cli-'))
  claudeBin = join(dir, 'claude')
  codexBin = join(dir, 'codex')
  log = join(dir, 'log.json')
  await writeFile(claudeBin, FAKE_CLAUDE)
  await writeFile(codexBin, FAKE_CODEX)
  await chmod(claudeBin, 0o755)
  await chmod(codexBin, 0o755)
  process.env.FAKE_LOG = log
})

afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

function collect() {
  const events: AIStreamEvent[] = []
  return { events, onEvent: (e: AIStreamEvent) => events.push(e) }
}

const readLog = async () => JSON.parse(await readFile(log, 'utf8'))

describe.runIf(posix)('Claude Code provider', () => {
  const provider = () =>
    createClaudeCodeProvider({
      binary: () => claudeBin,
      model: () => 'sonnet',
      extraArgs: () => [],
    })

  it('detects install and sign-in through the CLI', async () => {
    process.env.FAKE_LOGGED_IN = '1'
    expect(await provider().detect()).toMatchObject({
      available: true,
      installed: true,
      signedIn: true,
      version: '2.1.358 (Claude Code)',
    })
    process.env.FAKE_LOGGED_IN = '0'
    const s = await provider().detect()
    expect(s).toMatchObject({ available: false, installed: true, signedIn: false })
    expect(s.detail).toMatch(/not signed in/)
  })

  it('reports a missing CLI', async () => {
    const p = createClaudeCodeProvider({ binary: () => join(dir, 'nope'), model: () => undefined })
    expect(await p.detect()).toMatchObject({ available: false, installed: false })
  })

  it('streams a run with tools off, an empty working dir and the system prompt in a file', async () => {
    const { events, onEvent } = collect()
    const r = await provider().run(
      {
        runId: 'r1',
        provider: 'claude-code',
        system: 'SYSTEM "quoted" text',
        prompt: 'Design it',
        effort: 'low',
      },
      onEvent,
      new AbortController().signal,
    )
    expect(r.text).toBe('<screen name="Fake"><main class="bg-background">Hi</main></screen>')
    expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'delta', 'delta', 'done'])
    const run = await readLog()
    expect(run.stdin).toBe('Design it')
    expect(run.system).toBe('SYSTEM "quoted" text')
    expect(run.files).toEqual(['system-prompt.txt'])
    expect(run.args).toEqual(
      expect.arrayContaining([
        '-p',
        '--tools',
        '',
        '--strict-mcp-config',
        '--no-session-persistence',
      ]),
    )
    expect(run.args.join(' ')).toContain('--model sonnet --effort low')
    // The per-run directory is removed afterwards.
    await expect(stat(run.cwd)).rejects.toThrow()
  })

  it('sends images as a stream-json user message', async () => {
    await provider().run(
      {
        runId: 'r2',
        provider: 'claude-code',
        system: 's',
        prompt: 'What is this?',
        images: [{ data: 'aGk=', mediaType: 'image/png' }],
      },
      () => {},
      new AbortController().signal,
    )
    const run = await readLog()
    expect(run.args).toEqual(expect.arrayContaining(['--input-format', 'stream-json']))
    const msg = JSON.parse(run.stdin)
    expect(msg.message.content[0]).toMatchObject({ type: 'image', source: { data: 'aGk=' } })
    expect(msg.message.content[1]).toEqual({ type: 'text', text: 'What is this?' })
  })

  it('turns a not-signed-in result into an error', async () => {
    process.env.FAKE_AUTH_FAIL = '1'
    const { events, onEvent } = collect()
    await expect(
      provider().run(
        { runId: 'r3', provider: 'claude-code', system: 's', prompt: 'p' },
        onEvent,
        new AbortController().signal,
      ),
    ).rejects.toThrow("Claude Code isn't signed in")
    delete process.env.FAKE_AUTH_FAIL
    expect(events.at(-1)).toMatchObject({ type: 'error' })
    expect((events.at(-1) as { message: string }).message).toBe(
      "Claude Code isn't signed in. Open a terminal, run `claude` and sign in, then try again.\n\nDetails: Not logged in · Please run /login",
    )
    expect(events.some((e) => e.type === 'delta')).toBe(false)
  })

  it('kills the process when cancelled', async () => {
    process.env.FAKE_HANG = '1'
    const ac = new AbortController()
    const { events, onEvent } = collect()
    const p = provider().run(
      { runId: 'r4', provider: 'claude-code', system: 's', prompt: 'p' },
      onEvent,
      ac.signal,
    )
    setTimeout(() => ac.abort(), 300)
    await expect(p).rejects.toThrow('Cancelled')
    delete process.env.FAKE_HANG
    expect(events.at(-1)).toEqual({ runId: 'r4', type: 'cancelled' })
  })
})

describe.runIf(posix)('Codex provider', () => {
  const provider = () => createCodexProvider({ binary: () => codexBin, model: () => undefined })

  it('detects sign-in', async () => {
    process.env.FAKE_LOGGED_IN = '0'
    expect(await provider().detect()).toMatchObject({ available: false, signedIn: false })
    process.env.FAKE_LOGGED_IN = '1'
    expect(await provider().detect()).toMatchObject({
      available: true,
      signedIn: true,
      version: 'codex-cli 0.180.0',
    })
  })

  it('streams agent messages and passes images as files', async () => {
    const { events, onEvent } = collect()
    const r = await provider().run(
      {
        runId: 'c1',
        provider: 'codex',
        system: 'SYS',
        prompt: 'TASK',
        images: [{ data: Buffer.from('12345').toString('base64'), mediaType: 'image/jpeg' }],
      },
      onEvent,
      new AbortController().signal,
    )
    expect(r).toMatchObject({ text: '{"ok": true}', usage: { inputTokens: 10, outputTokens: 5 } })
    expect(
      events
        .filter((e) => e.type === 'delta')
        .map((e) => (e as { text: string }).text)
        .join(''),
    ).toBe('{"ok": true}')
    const run = await readLog()
    expect(run.images).toEqual([5])
    expect(run.args.slice(0, 7)).toEqual([
      'exec',
      '--json',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--ephemeral',
      '--color',
    ])
    expect(run.args.at(-1)).toBe('-')
    expect(run.stdin).toMatch(/<instructions>\nSYS\n<\/instructions>[\s\S]*<task>\nTASK\n<\/task>/)
  })
})

describe('argument builders and status parsing', () => {
  it('builds Claude Code args', () => {
    expect(claudeArgs({ systemFile: '/t/s.txt' })).not.toContain('--model')
    expect(
      claudeArgs({ systemFile: '/t/s.txt', model: 'opus', withImages: true }).join(' '),
    ).toContain('--input-format stream-json --model opus')
  })

  it('builds Codex args with images as --image=', () => {
    expect(codexArgs({ dir: '/d', model: 'gpt', imageFiles: ['/d/a.png'] })).toEqual(
      expect.arrayContaining(['-C', '/d', '-m', 'gpt', '--image=/d/a.png']),
    )
  })

  it('parses auth status output', () => {
    expect(parseClaudeAuthStatus('{"loggedIn": true}')).toBe(true)
    expect(parseClaudeAuthStatus('{"loggedIn": false, "apiProvider": "firstParty"}')).toBe(false)
    expect(parseClaudeAuthStatus('{"loggedIn": false, "apiProvider": "bedrock"}')).toBeUndefined()
    expect(parseClaudeAuthStatus('Logged in as someone')).toBeUndefined()
    expect(parseCodexLoginStatus('Logged in using an API key - sk-***')).toBe(true)
    expect(parseCodexLoginStatus('Not logged in')).toBe(false)
    expect(parseCodexLoginStatus('???')).toBeUndefined()
  })

  it('quotes Windows arguments for cmd.exe', () => {
    expect(quoteWinArg('')).toBe('""')
    expect(quoteWinArg('--json')).toBe('--json')
    expect(quoteWinArg('C:\\Users\\Jo Smith\\AppData\\s.txt')).toBe(
      '"C:\\Users\\Jo Smith\\AppData\\s.txt"',
    )
    expect(quoteWinArg('a "b"')).toBe('"a \\"b\\""')
  })
})
