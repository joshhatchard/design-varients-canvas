// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  codexLimits,
  createClaudeStreamParser,
  createCodexStreamParser,
  type CliStreamParser,
} from './streams'

function feed(parser: CliStreamParser, lines: unknown[]): string {
  return lines.map((l) => parser.line(typeof l === 'string' ? l : JSON.stringify(l))).join('')
}

const delta = (text: string, parent: string | null = null) => ({
  type: 'stream_event',
  parent_tool_use_id: parent,
  event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
})

describe('Claude Code stream-json', () => {
  it('streams partial text deltas and uses the result text as final', () => {
    const p = createClaudeStreamParser()
    const streamed = feed(p, [
      { type: 'system', subtype: 'init', model: 'claude-opus-5-6', tools: [] },
      { type: 'stream_event', parent_tool_use_id: null, event: { type: 'message_start' } },
      delta('<screen name="A">'),
      delta('<main></main></screen>'),
      'not json at all',
      {
        type: 'assistant',
        parent_tool_use_id: null,
        message: {
          model: 'claude-opus-5-6',
          content: [{ type: 'text', text: '<screen name="A"><main></main></screen>' }],
        },
      },
      {
        type: 'result',
        subtype: 'success',
        is_error: false,
        result: '<screen name="A"><main></main></screen>',
        total_cost_usd: 0.012,
        usage: { input_tokens: 100, output_tokens: 20 },
      },
    ])
    expect(streamed).toBe('<screen name="A"><main></main></screen>')
    expect(p.finish(0, '')).toEqual({
      text: '<screen name="A"><main></main></screen>',
      usage: { costUsd: 0.012, inputTokens: 100, outputTokens: 20 },
    })
  })

  it('falls back to whole assistant messages when there are no partial deltas', () => {
    const p = createClaudeStreamParser()
    const streamed = feed(p, [
      {
        type: 'assistant',
        parent_tool_use_id: null,
        message: {
          model: 'claude-sonnet-5-6',
          content: [
            { type: 'thinking', thinking: '' },
            { type: 'text', text: 'hello' },
          ],
        },
      },
    ])
    expect(streamed).toBe('hello')
    expect(p.finish(0, '').text).toBe('hello')
  })

  it('ignores subagent output', () => {
    const p = createClaudeStreamParser()
    expect(feed(p, [delta('sub', 'toolu_1'), delta('main')])).toBe('main')
  })

  // Shape recorded from Claude Code 2.1.358 when not signed in: exit code 1,
  // a synthetic assistant message, and a result with is_error true but
  // subtype "success".
  it('reports a failed sign-in as an error, not as model output', () => {
    const p = createClaudeStreamParser()
    const streamed = feed(p, [
      {
        type: 'assistant',
        parent_tool_use_id: null,
        session_id: 's',
        message: {
          model: '<synthetic>',
          role: 'assistant',
          content: [{ type: 'text', text: 'Not logged in · Please run /login' }],
        },
      },
      {
        type: 'result',
        subtype: 'success',
        is_error: true,
        result: 'Not logged in · Please run /login',
        total_cost_usd: 0,
        num_turns: 1,
      },
    ])
    expect(streamed).toBe('')
    expect(p.finish(1, '')).toMatchObject({ error: 'Not logged in · Please run /login' })
  })

  it('reports error subtypes and retries', () => {
    const p = createClaudeStreamParser()
    feed(p, [
      { type: 'system', subtype: 'api_retry', attempt: 1, error: 'rate_limit', error_status: 429 },
      { type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['boom'] },
    ])
    expect(p.finish(1, '').error).toBe('boom')
  })

  it('uses stderr when the CLI dies without a result', () => {
    const p = createClaudeStreamParser()
    expect(p.finish(2, 'error: unknown option --foo\n').error).toBe('error: unknown option --foo')
    const q = createClaudeStreamParser()
    feed(q, [{ type: 'system', subtype: 'api_retry', error: 'overloaded', error_status: 529 }])
    expect(q.finish(1, '').error).toBe('overloaded (HTTP 529)')
  })
})

describe('Codex exec --json', () => {
  it('diffs growing snapshots into deltas', () => {
    const p = createCodexStreamParser()
    const streamed = feed(p, [
      { type: 'thread.started', thread_id: 't' },
      { type: 'turn.started' },
      { type: 'item.started', item: { id: 'item_0', type: 'reasoning', text: 'thinking' } },
      { type: 'item.started', item: { id: 'item_1', type: 'agent_message', text: '' } },
      {
        type: 'item.updated',
        item: { id: 'item_1', type: 'agent_message', text: '<screen name="A">' },
      },
      {
        type: 'item.updated',
        item: { id: 'item_1', type: 'agent_message', text: '<screen name="A"><main>' },
      },
      {
        type: 'item.completed',
        item: {
          id: 'item_1',
          type: 'agent_message',
          text: '<screen name="A"><main></main></screen>',
        },
      },
      {
        type: 'turn.completed',
        usage: { input_tokens: 500, cached_input_tokens: 0, output_tokens: 40 },
      },
    ])
    expect(streamed).toBe('<screen name="A"><main></main></screen>')
    expect(p.finish(0, '')).toEqual({
      text: '<screen name="A"><main></main></screen>',
      usage: { inputTokens: 500, outputTokens: 40 },
    })
  })

  it('appends delta fragments', () => {
    const p = createCodexStreamParser()
    const streamed = feed(p, [
      {
        type: 'item.delta',
        item_id: 'm',
        item_type: 'agent_message',
        delta: { text_delta: 'Hel' },
      },
      { type: 'item.delta', item_id: 'm', item_type: 'agent_message', delta: { text: 'lo' } },
    ])
    expect(streamed).toBe('Hello')
    expect(p.finish(0, '').text).toBe('Hello')
  })

  it('handles completed-only messages and uses the last one as the answer', () => {
    const p = createCodexStreamParser()
    feed(p, [
      {
        type: 'item.completed',
        item: { id: 'a', type: 'agent_message', text: 'Let me design that.' },
      },
      { type: 'item.completed', item: { id: 'b', type: 'command_execution', command: 'ls' } },
      { type: 'item.completed', item: { id: 'c', type: 'agent_message', text: '{"ok": true}' } },
    ])
    expect(p.finish(0, '').text).toBe('{"ok": true}')
  })

  it('reports turn failures and stderr', () => {
    const p = createCodexStreamParser()
    feed(p, [{ type: 'turn.failed', error: { message: 'usage limit reached' } }])
    expect(p.finish(1, '').error).toBe('usage limit reached')
    const q = createCodexStreamParser()
    // Recorded from codex-cli 0.180 without a login: nothing on stdout.
    expect(
      q.finish(1, 'Error: Not logged in. Run `codex login` or set CODEX_API_KEY.\n').error,
    ).toBe('Error: Not logged in. Run `codex login` or set CODEX_API_KEY.')
  })
})

describe('plan limits', () => {
  it('reads Claude Code rate limit events into the outcome', () => {
    const p = createClaudeStreamParser()
    p.line(
      JSON.stringify({
        type: 'rate_limit_event',
        rate_limit_info: {
          status: 'allowed',
          rateLimitType: 'five_hour',
          resetsAt: 2_000_000_000,
          utilization: 0.42,
        },
      }),
    )
    p.line(JSON.stringify({ type: 'result', subtype: 'success', result: 'ok', usage: {} }))
    const out = p.finish(0, '')
    expect(out.limits).toEqual([
      {
        label: 'Session (5h)',
        usedPercent: 42,
        resetsAt: new Date(2_000_000_000 * 1000).toISOString(),
        status: 'allowed',
      },
    ])
  })

  it('reads Codex primary and secondary windows wherever they are nested', () => {
    const now = Date.parse('2026-12-26T00:00:00Z')
    expect(
      codexLimits(
        {
          type: 'token_count',
          rate_limits: {
            primary: { used_percent: 10, window_minutes: 300, resets_in_seconds: 60 },
            secondary: { used_percent: 55.6, window_minutes: 10080 },
          },
        },
        now,
      ),
    ).toEqual([
      { label: 'Session (5h)', usedPercent: 10, resetsAt: new Date(now + 60_000).toISOString() },
      { label: 'Weekly', usedPercent: 56 },
    ])
    expect(
      codexLimits({ type: 'x', msg: { rate_limits: { primary: { used_percent: 1 } } } }),
    ).toEqual([{ label: 'Session', usedPercent: 1 }])
  })

  it('leaves limits out when the CLI sends none', () => {
    const p = createCodexStreamParser()
    p.line(
      JSON.stringify({
        type: 'item.completed',
        item: { id: 'a', type: 'agent_message', text: 'hi' },
      }),
    )
    expect(p.finish(0, '').limits).toBeUndefined()
  })
})
